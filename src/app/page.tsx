import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { roleDestination } from "@/lib/roles";

export default async function HomePage() {
  const session = await auth();
  if (!session?.user) redirect("/entrar");
  redirect(roleDestination(session.user.role));
}
