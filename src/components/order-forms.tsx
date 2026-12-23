"use client";

import { propertyCodeLabel } from "@/lib/property-code";
import { startTransition, useActionState, useState, type ReactNode } from "react";
import { createInternal } from "@/app/ordens/interna";
import { Participants } from "./order-participants";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Upload, MapPin, UserRound } from "lucide-react";
import type { Responsibility, TicketStatus } from "@/generated/prisma/enums";
import { findProperties, addTicketMedia, addTicketNote, createTicket, markTicketPayment, transitionTicket, updateTriage } from "@/app/ordens/actions";
import type { ActionFeedback } from "@/lib/ticket-write";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { categories, dateTime, mediaStages, type slaHours, requesterTypes, responsibilities, statusLabel, urgencies } from "@/lib/tickets";
import { ContactSearch } from "@/components/contact-search";
import type { ContactRow } from "@/lib/contacts";
import { MediaField } from "@/components/media-field";
import { createTicketSchema, uploadsSchema } from "@/lib/ticket-validation";
import type { NovabaseProperty } from "@/lib/novabase-catalog";
import { PropertyEditor } from "@/components/property-editor";
import type { z } from "zod";

const fieldClass = "w-full min-w-0 rounded-lg border bg-card px-3 py-2.5 text-base focus-visible:outline-2 focus-visible:outline-ring sm:text-sm";

function Feedback({ state }: { state: ActionFeedback }) {
  if (state.error) return <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-destructive">{state.error}</p>;
  return state.success ? <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-primary">{state.success}</p> : null;
}

function Options({ labels }: { labels: Record<string, string> }) {
  return Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>);
}

function Field({ label, id, children }: { label: string; id: string; children: ReactNode }) {
  return <div className="grid gap-1.5 text-sm font-medium"><label htmlFor={id}>{label}</label>{children}</div>;
}

function fieldError(message?: string) {
  return message ? <span role="alert" className="text-xs text-destructive">{message}</span> : null;
}

export function NewOrderForm({ hours, managers, properties, canEditProperties, initialSearch, more, initialContact }: { hours:typeof slaHours; managers?:{id:string;name:string}[]; initialContact?: ContactRow | null; initialSearch: string; more: boolean; properties: NovabaseProperty[]; canEditProperties: boolean }) {
  const [internal,setInternal]=useState(false);
  const [normalState, normalAction, normalPending] = useActionState(createTicket, {});
  const [internalState, internalAction, internalPending] = useActionState(createInternal, {});
  const state=internal ? internalState : normalState;
  const pending=normalPending || internalPending;
  const [blocked, setBlocked] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [catalog, setCatalog] = useState(properties);
  const [limited, setLimited] = useState(more);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [editingProperty, setEditingProperty] = useState<NovabaseProperty | null | false>(false);
  const { register, handleSubmit, setValue, control, formState: { errors } } = useForm<z.input<typeof createTicketSchema>>({
    resolver: zodResolver(createTicketSchema),
    defaultValues: { contactId: initialContact?.id ?? "", requesterName: initialContact?.name ?? "",
      requesterContact: initialContact?.phone ?? "", requesterType: initialContact?.kind, propertyId: properties.length === 1 ? properties[0].id : "", urgency: "MEDIA" },
  });
  const selectedKind = useWatch({ control, name: "requesterType" });
  const contactId = useWatch({ control, name: "contactId" });
  function chooseContact(row?: ContactRow) {
    setValue("contactId", row?.id ?? "");
    setValue("requesterName", row?.name ?? "", { shouldValidate: !!row });
    setValue("requesterContact", row?.phone ?? "", { shouldValidate: !!row });
    setValue("requesterType", row?.kind ?? ("" as ContactRow["kind"]), { shouldValidate: Boolean(row) });
  }
  const urgency = useWatch({ control, name: "urgency" });
  const description = useWatch({ control, name: "description" }) ?? "";
  const selectedPropertyId = useWatch({ control, name: "propertyId" });

  return (
    <div className="space-y-5">
      {managers && <div className="grid grid-cols-2 gap-1 rounded-lg bg-secondary p-1 text-sm font-medium">
        {["Inquilino ou proprietário","Ordem interna"].map((label,i)=><button key={label} type="button" disabled={pending} aria-pressed={internal===!!i}
          onClick={()=>setInternal(!!i)} className="cursor-pointer rounded-md px-2 py-3 aria-pressed:bg-card aria-pressed:text-primary aria-pressed:shadow-xs">{label}</button>)}
      </div>}
      <section className="space-y-3 rounded-xl border bg-secondary/40 p-4" aria-label="Selecionar imóvel">
        <form onSubmit={async (event) => {
          event.preventDefault();
          if (searching || editingProperty !== false || pending) return;
          const term = String(new FormData(event.currentTarget).get("term") ?? "");
          setSearching(true);
          setSearchError("");
          try {
            const result = await findProperties(term);
            setCatalog(result.rows);
            setLimited(result.more);
            setValue("propertyId", result.rows.length === 1 ? result.rows[0].id : "", { shouldValidate: result.rows.length === 1 });
          } catch { setSearchError("Busca indisponível. Tente novamente."); }
          finally { setSearching(false); }
        }}>
          <label className="flex items-center gap-2 text-base font-semibold" htmlFor="imovel-busca"><MapPin className="size-5 text-primary" aria-hidden/>Buscar imóvel</label>
          <div className="mt-2 flex gap-2">
            <Input className="min-w-0 flex-1" name="term" id="imovel-busca" maxLength={120} defaultValue={initialSearch} placeholder="COD ou endereço" />
            <Button type="submit" variant="outline" disabled={pending || searching || editingProperty !== false}>{searching ? "Buscando…" : "Buscar"}</Button>
          </div>
          <p role="status" className="mt-2 text-xs text-muted-foreground">{searchError || (limited ? "Mostrando os primeiros " + catalog.length + " imóveis. Refine a busca." : !catalog.length ? "Nenhum imóvel encontrado." : catalog.length === 1 ? "Imóvel selecionado. Confira o endereço." : catalog.length + " imóveis encontrados.")}</p>
        </form>
        <Field label="Imóvel" id="ordem-imovel">
          <select disabled={pending || searching || editingProperty !== false} id="ordem-imovel" className={fieldClass} aria-invalid={Boolean(errors.propertyId)} value={selectedPropertyId ?? ""}
            onChange={(event) => setValue("propertyId", event.target.value, { shouldValidate: true })}>
            <option value="">Selecione um imóvel</option>
            {catalog.map(({ id, address, code }) => <option value={id} key={id}>{propertyCodeLabel(code)} · {address}</option>)}
          </select>
          {fieldError(errors.propertyId && "Selecione um imóvel.")}
        </Field>
        {canEditProperties && <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" disabled={searching} onClick={() => setEditingProperty(null)}>Adicionar imóvel</Button>
          {selectedPropertyId && <Button type="button" variant="outline" disabled={searching} onClick={() => {
            setEditingProperty(catalog.find(({ id }) => id === selectedPropertyId) ?? null);
          }}>Editar imóvel selecionado</Button>}
        </div>}
        {canEditProperties && editingProperty !== false && <PropertyEditor key={editingProperty?.id ?? "novo"} initial={editingProperty ?? undefined}
          onCancel={() => setEditingProperty(false)} onSaved={(property) => {
            setCatalog((current) => [...current.filter(({ id }) => id !== property.id), property].sort((a, b) => a.code.localeCompare(b.code)));
            setValue("propertyId", property.id, { shouldValidate: true });
            setEditingProperty(false);
          }} />}
      </section>
      <form noValidate onSubmit={(event) => {
        if (blocked || pending || searching || editingProperty !== false) { event.preventDefault(); return; }
        const data = new FormData(event.currentTarget);
        if (internal) {
          event.preventDefault();
          startTransition(()=>internalAction(data));
          return;
        }
        void handleSubmit(() => {
          setUploadError("");
          const files = data.getAll("files").filter((file) => file instanceof File && (file.name || file.size));
          if (!uploadsSchema.safeParse(files).success) {
            setUploadError("Confira a quantidade e o tamanho dos arquivos.");
            return;
          }
          if (!files.length) data.delete("files");
          startTransition(() => normalAction(data));
        })(event);
      }} className="space-y-5">
      <input type="hidden" {...register("propertyId")} />
      {internal ? <section className="space-y-4 rounded-xl border bg-secondary/40 p-4">
        <Field id="gestor-destino" label="Gestor patrimonial responsável pela triagem">
          <select name="managerId" id="gestor-destino" className={fieldClass} required defaultValue="">
            <option value="">Selecione o gestor</option>
            {managers?.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
          <p className="text-xs text-muted-foreground">A ordem ficará em Novo chamado até a análise do gestor escolhido.</p>
        </Field>
        <Participants/>
      </section> : <section className="space-y-4 rounded-xl border bg-secondary/40 p-4" aria-label="Dados do inquilino ou proprietário">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold"><UserRound className="size-5 text-primary" aria-hidden/>Quem está solicitando?</h2>
          <p className="mt-1 text-sm text-muted-foreground">{contactId ? "Contato selecionado. Confira o vínculo e o WhatsApp." : "Ao abrir a ordem, o contato será salvo em Pessoas para uso futuro."}</p>
        </div>
        <input type="hidden" {...register("contactId")} />
        {contactId ? <Button type="button" variant="outline" onClick={() => chooseContact()}>Trocar contato</Button>
          : <ContactSearch key={selectedPropertyId} property={selectedPropertyId} select={chooseContact} />}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Vínculo com o imóvel" id="ordem-solicitante-tipo">
            {contactId && <input type="hidden" name="requesterType" value={selectedKind} />}
            <select disabled={!!contactId} id="ordem-solicitante-tipo" className={fieldClass} aria-invalid={Boolean(errors.requesterType)} {...register("requesterType")}>
              <option value="">Selecione</option><Options labels={requesterTypes} />
            </select>
            {fieldError(errors.requesterType && "Selecione proprietário ou inquilino.")}
          </Field>
          <Field label="Nome completo" id="ordem-solicitante-nome">
            <Input readOnly={!!contactId} id="ordem-solicitante-nome" className="h-11 text-base" autoComplete="name" maxLength={120} aria-invalid={Boolean(errors.requesterName)} {...register("requesterName")} />
            {fieldError(errors.requesterName?.message)}
          </Field>
          <Field label="WhatsApp com DDD" id="ordem-solicitante-whatsapp">
            <Input readOnly={!!contactId} id="ordem-solicitante-whatsapp" className="h-11 text-base" type="tel" inputMode="tel" autoComplete="tel" maxLength={24} placeholder="(51) 99999-9999" aria-invalid={Boolean(errors.requesterContact)} {...register("requesterContact")} />
            {fieldError(errors.requesterContact && "Informe um número com DDD.")}
          </Field>
        </div>
      </section>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Categoria" id="ordem-categoria">
          <select id="ordem-categoria" className={fieldClass} aria-invalid={Boolean(errors.category)} {...register("category")}>
            <option value="">Selecione a categoria</option><Options labels={categories} />
          </select>
          {fieldError(errors.category && "Selecione uma categoria.")}
        </Field>
        <Field label="Urgência" id="ordem-urgencia">
          <select id="ordem-urgencia" className={fieldClass} {...register("urgency")}><Options labels={urgencies} /></select>
          <span className="text-xs text-muted-foreground">Prazo de atendimento de {hours[urgency]} horas a partir da abertura.</span>
        </Field>
      </div>
      <Field label="Descrição do problema" id="ordem-descricao">
        <textarea id="ordem-descricao" rows={5} maxLength={4000} aria-invalid={Boolean(errors.description)} className={fieldClass}
          placeholder="Descreva o que aconteceu e onde o problema ocorre." {...register("description")} />
        <span className="text-xs text-muted-foreground">{description.trim().length < 15 ? `Faltam ${15 - description.trim().length} caracteres` : `${description.length} / 4000`}</span>
        {fieldError(errors.description?.message)}
      </Field>
      <MediaField onBlocked={setBlocked} disabled={pending} />
      {uploadError && <Feedback state={{ error: uploadError }} />}
      <Feedback state={state} />
      <Button type="submit" className="h-11 w-full sm:w-auto sm:px-5" disabled={blocked || pending || searching || editingProperty !== false}>
        {pending ? "Abrindo ordem…" : internal ? "Encaminhar para triagem" : "Abrir ordem de serviço"} <ArrowRight aria-hidden="true" />
      </Button>
      </form>
    </div>
  );
}

export function StatusForm({ id, from, destinations, covered }: { covered?:boolean; id: string; from: TicketStatus; destinations: TicketStatus[] }) {
  const [to, setTo] = useState("");
  const [state, action, pending] = useActionState(transitionTicket, {});
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="from" value={from} />
      <Field label="Novo status" id="ordem-status">
        <select id="ordem-status" name="to" required value={to} onChange={(event) => setTo(event.target.value)} className={fieldClass}>
          <option value="">Selecione o status</option>
          {destinations.map((status) => <option key={status} value={status}>{statusLabel({status,covered,ownerCompleted:false,paid:false})}</option>)}
        </select>
      </Field>
      {to === "CANCELADO" && <Field label="Motivo do cancelamento" id="ordem-cancelamento">
        <textarea id="ordem-cancelamento" name="reason" rows={3} required maxLength={1000} className={fieldClass} />
      </Field>}
      <Feedback state={state} />
      <Button type="submit" disabled={pending || !to} variant={to === "CANCELADO" ? "destructive" : "default"}>
        {pending ? "Atualizando…" : "Atualizar status"}
      </Button>
    </form>
  );
}

export function TriageForm({ id, responsibility, providerId, providers }: {
  id: string;
  responsibility: Responsibility | null;
  providerId: string | null;
  providers: { id: string; name: string }[];
}) {
  const [state, action, pending] = useActionState(updateTriage, {});
  const [values, setValues] = useState({ responsibility: responsibility ?? "", providerId: providerId ?? "" });
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <Field label="Responsabilidade" id="ordem-responsabilidade">
        <select id="ordem-responsabilidade" name="responsibility" required value={values.responsibility} className={fieldClass}
          onChange={(event) => setValues({ ...values, responsibility: event.target.value })}>
          <option value="">A definir</option><Options labels={responsibilities} />
        </select>
      </Field>
      <Field label="Prestador" id="ordem-prestador">
        <select id="ordem-prestador" name="providerId" value={values.providerId} className={fieldClass}
          onChange={(event) => setValues({ ...values, providerId: event.target.value })}>
          <option value="">A definir</option>
          {providers.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select>
      </Field>
      <Feedback state={state} />
      <Button type="submit" variant="outline" disabled={pending}>{pending ? "Salvando…" : "Salvar triagem"}</Button>
    </form>
  );
}

export function PaymentForm({ id, paidAt }: { id: string; paidAt: Date | null }) {
  const [state, action, pending] = useActionState(markTicketPayment, {});
  const markPaid = !paidAt;
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="paid" value={String(markPaid)} />
      <p className="text-sm text-muted-foreground">{paidAt
        ? `Pagamento registrado em ${dateTime.format(paidAt)}.`
        : "Quando o pagamento for confirmado, esta ordem será finalizada."}</p>
      <Feedback state={state} />
      <Button type="submit" variant={markPaid ? "default" : "outline"} disabled={pending}>
        {pending ? "Salvando…" : markPaid ? "Confirmar pagamento" : "Voltar para pagamento pendente"}
      </Button>
    </form>
  );
}

export function NoteForm({ id, internal }: { id: string; internal: boolean }) {
  const [body, setBody] = useState("");
  const [state, action, pending] = useActionState(async (previous: ActionFeedback, form: FormData) => {
    const result = await addTicketNote(previous, form);
    if (result.success) setBody("");
    return result;
  }, {});
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <Field label="Nova atualização" id="ordem-nota">
        <textarea id="ordem-nota" name="body" rows={3} required minLength={3} maxLength={2000} className={fieldClass}
          placeholder="Registre o andamento ou uma informação relevante." value={body} onChange={(event) => setBody(event.target.value)} />
      </Field>
      {internal && <label className="flex items-center gap-2 text-sm text-muted-foreground">
        <input type="checkbox" name="internal" className="size-4 accent-primary" /> Visível somente para a equipe de gestão
      </label>}
      <Feedback state={state} />
      <Button type="submit" variant="outline" disabled={pending}>{pending ? "Registrando…" : "Registrar atualização"}</Button>
    </form>
  );
}

export function AttachmentForm({ id, stages }: { id: string; stages: (keyof typeof mediaStages)[] }) {
  const [state, action, pending] = useActionState(addTicketMedia, {});
  const [blocked, setBlocked] = useState(false);
  const [uploadError, setUploadError] = useState("");
  return (
    <form action={action} onSubmit={(event) => {
      const selected = new FormData(event.currentTarget).getAll("files").filter((file) => file instanceof File && (file.name || file.size));
      if (blocked || !selected.length || !uploadsSchema.safeParse(selected).success) {
        event.preventDefault();
        setUploadError("Selecione arquivos dentro dos limites de tamanho e quantidade.");
      } else setUploadError("");
    }} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <Field label="Etapa do anexo" id="ordem-anexo-etapa">
        <select id="ordem-anexo-etapa" name="stage" className={fieldClass}>
          {stages.map((stage) => <option key={stage} value={stage}>{mediaStages[stage]}</option>)}
        </select>
      </Field>
      <MediaField onBlocked={setBlocked} disabled={pending} />
      {uploadError && <Feedback state={{ error: uploadError }} />}
      <Feedback state={state} />
      <Button type="submit" variant="outline" disabled={blocked || pending}><Upload aria-hidden="true" /> {pending ? "Enviando…" : "Adicionar anexos"}</Button>
    </form>
  );
}
