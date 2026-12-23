"use server";

import { executives } from "@/lib/roles";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/access";
import { getDatabase } from "@/lib/db";
import { restoreOrder, restoreTarget } from "@/lib/order-management";
import { actionError, refreshTicket, type ActionFeedback } from "@/lib/ticket-write";

export async function restoreTicket(_: ActionFeedback, form: FormData): Promise<ActionFeedback> {
  const user = await requireUser(executives);
  const parsed = restoreTarget.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Atualize a lixeira e tente novamente." };
  try {
    await getDatabase().$transaction(tx => restoreOrder(tx, user, parsed.data));
  } catch (error) {
    return actionError(error);
  }
  revalidatePath("/ordens/lixeira");
  revalidatePath("/pessoas");
  refreshTicket(parsed.data.id);
  redirect("/ordens/" + parsed.data.id);
}
