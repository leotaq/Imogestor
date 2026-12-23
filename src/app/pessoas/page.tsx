import { personnelRoles } from "@/lib/roles";
import { UserRound, Search } from "lucide-react";
import { roleScope } from "@/lib/roles";
import Link from "next/link";
import { OperationShell } from "@/components/operation-shell";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireUser } from "@/lib/access";
import { internalRoles, managementRoles } from "@/lib/roles";
import { contactFields, contactFilter, type ContactRow } from "@/lib/contacts";
import { getDatabase } from "@/lib/db";
import { ProviderSkills } from "./provider-skills";
import { getAccountNames } from "@/lib/novabase-catalog";
import { Accounts } from "@/app/usuarios/accounts";
import { ContactEditor } from "./contact-editor";

export const metadata = { title: "Pessoas" };

export default async function People({ searchParams }: { searchParams: Promise<{ editar?:string; grupo?: string; novo?: string; q?: string; pagina?: string }> }) {
  const user = await requireUser([...internalRoles,"RH"]);
  const params = await searchParams;
  const tabs = [
    ...(personnelRoles.includes(user.role) ? [["equipe", "Equipe"], ["prestadores", "Prestadores"]] : []),
    ...(user.role === "GESTOR_PATRIMONIAL" ? [["prestadores", "Prestadores"]] : []),
    ["inquilinos", "Inquilinos"], ["proprietarios", "Proprietários"],
    ...(personnelRoles.includes(user.role) ? [["acessos", "Todos os acessos"]] : []),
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
    <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Pessoas</h1>
    <p className="mt-2 text-sm text-muted-foreground">Inquilinos e proprietários podem solicitar manutenção sem uma conta de acesso.</p>
    <nav aria-label="Grupos de pessoas" className="my-5 flex flex-wrap gap-x-5 gap-y-2 border-b pb-2">
      {tabs.map(([key,label]) => <Link key={key} href={"/pessoas?grupo=" + key} aria-current={key === group ? "page" : undefined}
        className="py-2 text-sm text-muted-foreground hover:text-primary aria-[current]:font-semibold aria-[current]:text-primary aria-[current]:underline aria-[current]:decoration-2 aria-[current]:underline-offset-8">{label}</Link>)}
    </nav>
    {kind ? <section key={group}>
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold">{title} · {total}</h2><ContactEditor kind={kind} /></header>
      <form className="mb-4 flex flex-wrap items-center gap-2">
        <input type="hidden" name="grupo" value={group} />
        <Input type="search" name="q" aria-label="Buscar contato" placeholder="Nome ou WhatsApp" defaultValue={q} maxLength={120} className="h-10 min-w-40 max-w-md flex-1" />
        <Button className="h-10"><Search aria-hidden/>Buscar</Button>
        {q && <Link href={"/pessoas?grupo="+group} className="text-sm text-primary underline">Limpar</Link>}
      </form>
      <ul className="divide-y rounded-xl border bg-card shadow-xs">
        {contacts.map(contact => <li key={contact.id} className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-secondary/40">
          <div className="flex min-w-0 items-center gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary text-primary"><UserRound aria-hidden className="size-5"/></span><div className="min-w-0"><h3 className="font-semibold wrap-anywhere">{contact.name}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{contact.phone} · <Link className="underline" href={"/ordens?contato="+contact.id}>{contact._count.tickets} {contact._count.tickets === 1 ? "ordem" : "ordens"}</Link></p>
          </div></div>
          <div className="flex flex-wrap items-center gap-2">
            {managementRoles.includes(user.role) && <ContactEditor contact={contact} kind={kind} />}
            <Link href={"/ordens/nova?contato="+contact.id} className={buttonVariants()}>Nova ordem</Link>
          </div>
        </li>)}
      </ul>
      {!contacts.length && <p className="py-8 text-center text-sm text-muted-foreground">{q ? "Nenhum contato encontrado." : "Adicione o primeiro contato aqui ou durante a abertura de uma ordem."}</p>}
      {pages > 1 && <nav className="flex items-center gap-4 py-4 text-sm">{page > 1 && <Link href={url(page-1)}>Anterior</Link>}Página {page} de {pages}{page < pages && <Link href={url(page+1)}>Próxima</Link>}</nav>}
    </section> : user.role === "GESTOR_PATRIMONIAL" && group === "prestadores" ? <ProviderDirectory /> : <Accounts editSelf={params.editar==="me"&&user.role==="ADMIN"} group={group} create={params.novo === "prestador"} />}
  </OperationShell>;
}

async function ProviderDirectory() {
  await requireUser(["GESTOR_PATRIMONIAL"]);
  const providers = await getDatabase().user.findMany({
    where: { ...roleScope(["PRESTADOR"]), active: true },
    select: { id: true, name: true, sourcePersonId: true, specialties: true },
    orderBy: { name: "asc" },
  });
  const nameOf = await getAccountNames(providers);
  return <section>
    <h2 className="text-xl font-semibold">Prestadores ativos · {providers.length}</h2>
    <p className="my-3 text-sm text-muted-foreground">Organize as especialidades aqui. Para selecionar ou convidar um prestador, abra a ordem de serviço.</p>
    <div className="grid gap-3 md:grid-cols-2">
      {providers.map(p => <ProviderSkills key={p.id} id={p.id} name={nameOf(p).name} specialties={p.specialties} />)}
    </div>
  </section>;
}
