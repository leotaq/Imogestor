import Link from "next/link";
import { OperationShell } from "@/components/operation-shell";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireUser } from "@/lib/access";
import { internalRoles, managementRoles } from "@/lib/roles";
import { contactFields, contactFilter, type ContactRow } from "@/lib/contacts";
import { getDatabase } from "@/lib/db";
import { Accounts } from "@/app/usuarios/accounts";
import { ContactEditor } from "./contact-editor";

export const metadata = { title: "Pessoas" };

export default async function People({ searchParams }: { searchParams: Promise<{ grupo?: string; novo?: string; q?: string; pagina?: string }> }) {
  const user = await requireUser(internalRoles);
  const params = await searchParams;
  const tabs = [
    ...(user.role === "ADMIN" ? [["equipe", "Equipe"], ["prestadores", "Prestadores"]] : []),
    ["inquilinos", "Inquilinos"], ["proprietarios", "Proprietários"],
    ...(user.role === "ADMIN" ? [["acessos", "Todos os acessos"]] : []),
  ];
  const [group, title] = tabs.find(([id]) => id === params.grupo) ?? tabs[0];
  const kind: ContactRow["kind"] | null = group === "inquilinos" ? "INQUILINO" : group === "proprietarios" ? "PROPRIETARIO" : null;
  const q = typeof params.q === "string" ? params.q.trim().slice(0,120) : "";
  const where = kind ? { ...contactFilter(q), kind } : null;
  const total = where ? await getDatabase().contact.count({ where }) : 0;
  const pages = Math.max(1, Math.ceil(total / 30));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(params.pagina) || 1)));
  const contacts = where ? await getDatabase().contact.findMany({
    where, orderBy: [{ name: "asc" }, { id: "asc" }], take: 30, skip: (page-1)*30,
    select: { ...contactFields, _count: { select: { tickets: { where: { deletedAt: null } } } } },
  }) : [];
  const url = (n: number) => "/pessoas?" + new URLSearchParams({ grupo: group, q, pagina: String(n) });
  return <OperationShell user={user} section="pessoas">
    <h1 className="text-3xl font-semibold tracking-tight">Pessoas</h1>
    <p className="mt-2 text-sm text-muted-foreground">Inquilinos e proprietários podem solicitar manutenção sem uma conta de acesso.</p>
    <nav aria-label="Grupos de pessoas" className="my-6 flex flex-wrap gap-2">
      {tabs.map(([key,label]) => <Link key={key} href={"/pessoas?grupo=" + key} aria-current={key === group ? "page" : undefined}
        className={buttonVariants({ variant: key === group ? "default" : "outline", className: "min-h-10" })}>{label}</Link>)}
    </nav>
    {kind ? <section key={group}>
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold">{title} · {total}</h2><ContactEditor kind={kind} /></header>
      <form className="mb-4 flex flex-wrap items-center gap-2">
        <input type="hidden" name="grupo" value={group} />
        <Input type="search" name="q" aria-label="Buscar contato" placeholder="Nome ou WhatsApp" defaultValue={q} maxLength={120} className="min-w-40 flex-1" />
        <Button variant="outline">Buscar</Button>
        {q && <Link href={"/pessoas?grupo="+group} className="text-sm text-primary underline">Limpar</Link>}
      </form>
      <ul className="divide-y rounded-xl border bg-card shadow-xs">
        {contacts.map(contact => <li key={contact.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="min-w-0"><h3 className="font-semibold wrap-anywhere">{contact.name}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{contact.phone} · <Link className="underline" href={"/ordens?contato="+contact.id}>{contact._count.tickets} {contact._count.tickets === 1 ? "ordem" : "ordens"}</Link></p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {managementRoles.includes(user.role) && <ContactEditor contact={contact} kind={kind} />}
            <Link href={"/ordens/nova?contato="+contact.id} className={buttonVariants()}>Nova ordem</Link>
          </div>
        </li>)}
      </ul>
      {!contacts.length && <p className="py-8 text-center text-sm text-muted-foreground">{q ? "Nenhum contato encontrado." : "Adicione o primeiro contato aqui ou durante a abertura de uma ordem."}</p>}
      {pages > 1 && <nav className="flex items-center gap-4 py-4 text-sm">{page > 1 && <Link href={url(page-1)}>Anterior</Link>}Página {page} de {pages}{page < pages && <Link href={url(page+1)}>Próxima</Link>}</nav>}
    </section> : <Accounts group={group} create={params.novo === "prestador"} />}
  </OperationShell>;
}
