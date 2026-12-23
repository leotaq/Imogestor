"use server";

import { executives } from "@/lib/roles";
import { randomBytes, randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/access";
import { tokenHash } from "@/lib/approval";
import { whatsappPhoneSchema } from "@/lib/credentials";
import { getDatabase } from "@/lib/db";
import { byRepairLink } from "@/lib/owner-repair";
import { eligible, paused, proofs } from "@/lib/repair-rules";
import { ticketId } from "@/lib/ticket-validation";
import { actionError, saveMedia, lockTicket, lockedTicket, OperationError, refreshTicket, type ActionFeedback } from "@/lib/ticket-write";
import { parseSaoPauloDate, saoPauloDateInput, dateTime } from "@/lib/tickets";

type Feedback = ActionFeedback & { link?:string };
const stale="Os dados mudaram. Atualize a página antes de continuar.";
const clear={linkHash:null,expires:null};
function refresh(id:string) {
  refreshTicket(id);
  revalidatePath("/notificacoes");
  revalidatePath("/ordens/"+id+"/comunicacao");
}
const management=z.object({
  id:ticketId, revision:z.union([z.literal("new"),z.uuid()]),
  intent:z.enum(["link","accept","revise","finish","release","requirements"]),
  note:z.string().trim().max(800).default(""),
  checks:z.array(z.enum(proofs)).max(proofs.length),
});

export async function manageRepair(_:Feedback, form:FormData):Promise<Feedback>{
  const actor=await requireUser(["GESTOR_PATRIMONIAL",...executives]);
  const parsed=management.safeParse({...Object.fromEntries(form),checks:form.getAll(form.get("intent")==="finish"?"verified":"checks")});
  if (!parsed.success) return {error:"Confira os campos da solicitação."};
  const {id,revision,intent,note,checks}=parsed.data;
  try {
    const response=await getDatabase().$transaction(async tx=>{
      const t=await lockedTicket(tx,actor,id);
      const assignment=await tx.ticketAssignment.findUnique({where:{ticketId:id}});
      if (assignment?.managerId!==actor.id) throw new OperationError("Apenas o responsável atual pode conduzir o reparo.");
      const r=await tx.ownerRepair.findUnique({where:{ticketId:id}});
      if ((r?.revision ?? "new")!==revision || (r?.deadline ? t.status!=="EM_EXECUCAO" : !eligible(t))) throw new OperationError(stale);
      const where={ticketId:id};
      const next={revision:randomUUID()};
      async function record(action:string,details:string) {
        await tx.ticketLog.create({data:{ticketId:id,userId:actor.id, actorRole: actor.role,action,details,isInternal:true}});
        return {success:action};
      }
      if (intent==="link" && (!r || ["invited","released","revise","active"].includes(r.phase))) {
        const base=URL.parse(process.env.PUBLIC_APP_URL || process.env.AUTH_URL || "");
        if (!base || !["http:","https:"].includes(base.protocol)) throw new OperationError("Configure o endereço público do Imogestor.");
        const token=randomBytes(32).toString("base64url");
        const expires=new Date(Date.now()+7*86400000);
        const data={...next,phase:r && paused(r.phase) ? r.phase : "invited",linkHash:tokenHash(token),expires};
        await tx.ownerRepair.upsert({where,create:{ticketId:id,...data},update:data});
        return {...await record("Link do proprietário gerado","Válido até "+dateTime.format(expires)),link:base.origin+"/reparo/"+token};
      }
      if (!r) throw new OperationError(stale);
      if (intent==="release" && r.phase!=="released") {
        if (!note) throw new OperationError("Registre o motivo da retomada.");
        if (r.deadline) await tx.ticket.update({where:{id},data:{status:"EM_COTACAO",scheduledEndAt:null}});
        await tx.ownerRepair.update({where,data:{...next,...clear,phase:"released",deadline:null,proposed:null,owner:null,executor:null,phone:null,access:null,requirements:[],photoIds:[]}});
        return record("Condução retomada pela imobiliária",note);
      }
      if (intent==="revise" && ["review","active","reported"].includes(r.phase)) {
        if (!note) throw new OperationError("Registre o motivo do novo prazo.");
        await tx.ownerRepair.update({where,data:{...clear,...next,phase:"revise",proposed:null}});
        return record("Nova proposta de prazo solicitada",note);
      }
      if (intent==="accept" && r.phase==="review" && r.proposed) {
        if (saoPauloDateInput(r.proposed)<saoPauloDateInput(new Date())) throw new OperationError("A data proposta passou. Peça um novo prazo.");
        if (await tx.quote.count({where:{ticketId:id,status:"APROVADO"}})) throw new OperationError("Já existe uma contratação aprovada.");
        const deadline=new Date(r.proposed.getTime()+86400000-1);
        await tx.quote.updateMany({where:{ticketId:id,status:"ENVIADO_PROPRIETARIO"},data:{status:"PENDENTE"}});
        await tx.ticket.update({where:{id},data:{status:"EM_EXECUCAO",approvalToken:null,approvalExpiresAt:null,assignedProviderId:null,scheduledEndAt:deadline}});
        await tx.ownerRepair.update({where,data:{...clear,...next,phase:"active",deadline,requirements:checks,photoIds:[]}});
        return record("Reparo confirmado pelo gestor",r.executor+" · até "+dateTime.format(deadline)+" · comprovações: "+(checks.join(", ")||"nenhuma"));
      }
      if (intent==="requirements" && ["active","reported"].includes(r.phase)) {
        const needsPhotos=r.phase==="reported" && checks.includes("Fotos") && !r.photoIds.length;
        await tx.ownerRepair.update({where,data:{...next,requirements:checks,...(needsPhotos?{phase:"active"}:{})}});
        return record("Comprovações atualizadas",checks.join(", ")||"Sem exigência adicional");
      }
      if (intent==="finish" && ["active","reported"].includes(r.phase)) {
        if (r.requirements.includes("Fotos") && (!r.photoIds.length || r.phase!=="reported" ||
          !await tx.ticketMedia.count({where:{ticketId:id,id:{in:r.photoIds},fileType:"IMAGE",stage:"EXECUCAO_DEPOIS"}}))) {
          throw new OperationError("Aguarde as fotos do proprietário pelo link de conclusão.");
        }
        if (!note || !r.requirements.every(c=>checks.includes(c as typeof checks[number]))) throw new OperationError("Registre a verificação e confira cada comprovação exigida.");
        await tx.ticket.update({where:{id},data:{status:"FINALIZADO",finalizedAt:new Date()}});
        await tx.ownerRepair.update({where,data:{...clear,...next,phase:"done"}});
        return record("Reparo do proprietário validado",note+" · "+(r.requirements.join(", ")||"Sem comprovações adicionais"));
      }
      throw new OperationError(stale);
    });
    refresh(id);
    return response;
  } catch(error){return actionError(error);}
}

const contact=z.object({
  owner:z.string().trim().min(2).max(120),phone:whatsappPhoneSchema,
  executor:z.string().trim().min(2).max(120),access:z.string().trim().min(2).max(400),
});
export async function proposeRepair(_:Feedback,form:FormData):Promise<Feedback>{
  const token=String(form.get("token"));
  const unavailable="Link indisponível ou já usado. Peça outro ao gestor.";
  try {
    const initial=await byRepairLink(token);
    if (!initial) return {error:unavailable};
    const ticketId=initial.ticketId;
    const files=form.getAll("files");
    const report=initial.phase==="active";
    if (initial.phase!==form.get("phase") || (!report && files.length)) return {error:unavailable};
    if (report && initial.requirements.includes("Fotos") && !files.length) return {error:"Anexe ao menos uma foto da conclusão."};
    if (files.length>5 || files.some(f=>!(f instanceof File) || !f.size) ||
        files.reduce((total,f)=>total+(f instanceof File?f.size:0),0)>4*1024*1024) {
      return {error:"Envie até cinco fotos, com no máximo 4 MB no total após o preparo."};
    }
    await saveMedia(form,media=>getDatabase().$transaction(async tx=>{
      await lockTicket(tx,ticketId);
      const r=await byRepairLink(token,tx);
      if (!r || r.ticketId!==ticketId || r.phase!==form.get("phase")) throw new OperationError(unavailable);
      const data={...clear,revision:randomUUID()};
      const where={ticketId};
      let action, details;
      if (r.phase==="active") {
        details=String(form.get("note")??"").trim();
        if (!details || details.length>800) throw new OperationError("Descreva o serviço realizado.");
        if (r.requirements.includes("Fotos") && !media.length) throw new OperationError("Anexe ao menos uma foto da conclusão.");
        if (media.length) {
          await tx.ticketMedia.createMany({data:media.map(file=>({...file,ticketId,stage:"EXECUCAO_DEPOIS" as const}))});
          details+=" · Fotos anexadas: "+media.length;
        }
        await tx.ownerRepair.update({where,data:{...data,phase:"reported",photoIds:media.map(m=>m.id)}});
        action="Conclusão informada pelo proprietário";
      } else {
        const proposed=parseSaoPauloDate(String(form.get("date")));
        if (!proposed || saoPauloDateInput(proposed)<saoPauloDateInput(new Date())) throw new OperationError("Informe hoje ou uma data futura.");
        const input=contact.safeParse(Object.fromEntries(form));
        if (r.phase==="invited" && !input.success) throw new OperationError("Confira nome, WhatsApp com DDD, executor e acesso.");
        const fields=r.phase==="invited" ? input.data : undefined;
        await tx.ownerRepair.update({where,data:{...data,...fields,proposed,phase:"review"}});
        action="Proposta de reparo do proprietário";
        details=(fields?.executor ?? r.executor)+" · prazo proposto "+saoPauloDateInput(proposed).split("-").reverse().join("/");
      }
      await tx.ticketLog.create({data:{ticketId,action,details,isInternal:true}});
    }),true);
    refresh(ticketId);
  }catch(error){return actionError(error);}
  redirect("/reparo/recebido");
}
