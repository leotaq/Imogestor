import Link from "next/link";
import { OperationShell } from "@/components/operation-shell";
import { requireUser } from "@/lib/access";
import { messageTemplates } from "@/lib/communication";
import { Models } from "./models";

export default async function TemplatesPage() {
  const user=await requireUser(["ADMIN"]);
  return <OperationShell user={user} section="avisos">
    <Link href="/notificacoes?aba=whatsapp" className="text-sm text-primary">← WhatsApp pendente</Link>
    <h1 className="my-4 text-2xl font-semibold tracking-tight sm:text-3xl">Modelos de mensagens</h1>
    <Models models={await messageTemplates()}/>
  </OperationShell>;
}
