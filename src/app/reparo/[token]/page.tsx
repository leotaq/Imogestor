import type { Metadata } from "next";
import { PublicShell } from "@/components/public-shell";
import { byRepairLink } from "@/lib/owner-repair";
import { categories, saoPauloDateInput } from "@/lib/tickets";
import { OwnerForm } from "./owner-form";

export const metadata:Metadata={title:"Reparo pelo proprietário",robots:{index:false,follow:false},referrer:"no-referrer"};
export const dynamic="force-dynamic";

export default async function RepairPage({params}:{params:Promise<{token:string}>}){
  const {token}=await params;
  const row=await byRepairLink(token);
  if(!row) return <PublicShell><h1 className="text-2xl font-semibold">Link indisponível</h1>
    <p>O link já foi usado, expirou ou a ordem mudou. Se necessário, peça um novo link à imobiliária.</p></PublicShell>;
  return <PublicShell>
    <p className="mb-2 text-sm font-medium text-primary">{row.ticket.protocol} · {categories[row.ticket.category]}</p>
    <OwnerForm token={token} phase={row.phase} today={saoPauloDateInput(new Date())} requirements={row.requirements}/>
  </PublicShell>;
}
