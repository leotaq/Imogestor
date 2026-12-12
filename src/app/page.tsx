import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { internalRoles } from "@/lib/roles";

export default async function HomePage() {
  const session = await auth();
  if (!session?.user) redirect("/entrar");
  redirect(internalRoles.includes(session.user.role) ? "/gestao" : "/ordens");
}
