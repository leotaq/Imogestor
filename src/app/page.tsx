import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { managesTickets } from "@/lib/ticket-policy";

export default async function HomePage() {
  const session = await auth();
  if (!session?.user) redirect("/entrar");
  redirect(managesTickets(session.user) ? "/gestao" : "/ordens");
}
