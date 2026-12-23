import { Plus } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { inspectionManagers } from "@/lib/roles";
import type { Actor } from "@/lib/ticket-policy";

export function InspectionNav({user,active}:{user:Actor;active:string}) {
  const manager=inspectionManagers.includes(user.role);
  const links=[["lista",manager?"Solicitações":"Minhas vistorias","/vistorias"],
    ["agenda","Agenda","/vistorias/agenda"],["historico","Histórico","/vistorias/historico"],["avisos","Avisos","/vistorias/avisos"]];
  return <nav aria-label="Áreas de vistorias" className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-b pb-2">
    {links.map(([id,label,href])=><Link key={id} href={href} aria-current={id===active?"page":undefined}
      className={`py-2 text-sm hover:text-primary ${id===active?"font-semibold text-primary underline decoration-2 underline-offset-8":"text-muted-foreground"}`}>{label}</Link>)}
    {manager && <Link href="/vistorias/nova" className={buttonVariants({size:"sm",className:"sm:ml-auto"})}><Plus aria-hidden className="size-4"/>Nova solicitação</Link>}
  </nav>;
}
