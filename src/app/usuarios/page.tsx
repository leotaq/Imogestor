import { redirect } from "next/navigation";
import { requireUser } from "@/lib/access";

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ novo?: string; perfil?: string }> }) {
  await requireUser(["ADMIN"]);
  const { novo, perfil } = await searchParams;
  if (novo === "prestador") redirect("/pessoas?grupo=prestadores&novo=prestador");
  redirect(perfil === "PRESTADOR" ? "/pessoas?grupo=prestadores" : "/pessoas?grupo=acessos");
}
