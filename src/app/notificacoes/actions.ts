"use server";

import { roleScope } from "@/lib/roles";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/access";
import { getDatabase } from "@/lib/db";
import { assignmentRoles } from "@/lib/roles";
import { noticeFeed } from "@/lib/notices";
import { kinds, officeSchema, personalSchema } from "@/lib/notice-rules";
import type { ActionFeedback } from "@/lib/ticket-write";

export async function changeNotice(form: FormData) {
  const actor = await requireUser(assignmentRoles);
  const input = z.object({ key: z.string().max(300), op: z.enum(["read","pin","unpin"]) }).parse(Object.fromEntries(form));
  const { key, op } = input;
  const item = (await noticeFeed(actor))?.notices.find(n => n.key === key);
  if (!item) return;
  const db = getDatabase();
  if (op === "read" && item.transfer) {
    await db.ticketAssignment.updateMany({ where: { ticketId: item.id, managerId: actor.id, revision: item.transfer }, data: { unread: false } });
    revalidatePath("/ordens");
  } else {
    const scope = op === "read" ? "user:" + actor.id : "team";
    const data = { actorId: actor.id, ...(op === "read" ? { read: true } : { priority: op === "pin" }) };
    await db.noticeFlag.upsert({ where: { scope_key: { scope, key } }, create: { scope, key, ...data }, update: data });
  }
  revalidatePath("/notificacoes");
}

export async function saveSettings(_: ActionFeedback, form: FormData): Promise<ActionFeedback> {
  const team = form.get("scope") === "office";
  const actor = await requireUser(team ? ["ADMIN"] : assignmentRoles);
  const times = { start: form.get("start"), end: form.get("end") };
  const parsed = team ? officeSchema.safeParse({ ...times, days: form.getAll("days").map(Number), duty: form.getAll("duty") })
    : personalSchema.safeParse({ ...times, custom: form.has("custom"),
      events: Object.fromEntries(Object.keys(kinds).map(k => [k,form.getAll(k)])) });
  if (!parsed.success || parsed.data.start >= parsed.data.end) return { error: "Confira os dias e informe um horário final após o inicial." };
  const config = parsed.data;
  const db = getDatabase();
  if ("duty" in config) {
    const total = await db.user.count({ where: { id: { in: config.duty }, active: true, ...roleScope(assignmentRoles) } });
    if (total !== config.duty.length) return { error: "Confira os plantonistas ativos." };
  }
  const scope = team ? "office" : "user:" + actor.id;
  await db.noticeSettings.upsert({ where: { scope }, create: { scope, config }, update: { config } });
  revalidatePath("/notificacoes");
  return { success: "Preferências salvas." };
}
