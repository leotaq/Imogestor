"use server";

import { personnelRoles } from "@/lib/roles";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/access";
import { getDatabase } from "@/lib/db";
import type { ActionFeedback } from "@/lib/ticket-write";
import { AccountError, applyUserChange, parseUserChange } from "@/lib/user-management";

export async function manageUser(form: FormData): Promise<ActionFeedback> {
  const actor = await requireUser(personnelRoles);
  let success: string;
  try {
    const change = await parseUserChange(form,actor.role);
    success = await getDatabase().$transaction((tx) => applyUserChange(tx, actor, change));
  } catch (error) {
    if (error instanceof AccountError) return { error: error.message };
    const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
    if (code === "P2002") return { error: "Já existe uma conta com este nome de usuário, e-mail, telefone ou vínculo de equipe." };
    if (code === "P2003") return { error: "Esta conta tem registros vinculados. Desative o acesso para preservar o histórico." };
    if (code === "P2034" || code === "P2025") return { error: "O acesso mudou. Atualize a página e tente novamente." };
    console.error("Falha na gestão de usuários.", code);
    return { error: "Não foi possível salvar a alteração. Tente novamente." };
  }

  revalidatePath("/minha-conta");
  revalidatePath("/usuarios");
  revalidatePath("/pessoas");
  revalidatePath("/ordens", "layout");
  revalidatePath("/gestao");
  return { success };
}
