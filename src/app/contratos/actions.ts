"use server";
import { executives } from "@/lib/roles";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fileTypeFromBuffer } from "file-type";
import { requireUser } from "@/lib/access";
import { contractRoles, documentReviewRoles } from "@/lib/roles";
import { getDatabase } from "@/lib/db";
import { configSchema, fmt, protocol } from "@/lib/contracts";
import {
  createTask,
  changeTask,
  taskSchema,
  changeSchema,
} from "@/lib/contract-service";
import {
  actionError,
  OperationError,
  type ActionFeedback,
} from "@/lib/ticket-write";

export async function visitOptions(propertyId: string) {
  await requireUser(documentReviewRoles);
  const db = getDatabase();
  const used = await db.contractTask.findMany({
    where: { propertyId, inspectionId: { not: null } },
    select: { inspectionId: true },
  });
  return db.inspection.findMany({
    where: {
      propertyId,
      type: "OCUPACAO",
      status: { not: "CANCELADA" },
      id: { notIn: used.map((r) => r.inspectionId!) },
    },
    select: { id: true, protocol: true, status: true },
    orderBy: { createdAt: "desc" },
  });
}
export async function matchingContracts(propertyId: string) {
  const user = await requireUser([...executives, "GESTOR", "GESTOR_PATRIMONIAL","RH"]);
  if (!documentReviewRoles.includes(user.role)) return [];
  const rows = await getDatabase().contractTask.findMany({
    where: { propertyId, stage: { not: "canceled" }, inspectionId: null },
    orderBy: { delivery: "desc" },
  });
  return rows.map((r) => ({
    id: r.id,
    due: r.visitDue,
    label:
      protocol(r) +
      " · Entrega " +
      fmt(r.delivery) +
      " · Vistoria até " +
      fmt(r.visitDue) +
      (r.visitPlan === "waived" ? " · Dispensada" : ""),
  }));
}
export async function save(
  _: ActionFeedback,
  f: FormData,
): Promise<ActionFeedback> {
  const a = await requireUser(contractRoles),
    db = getDatabase(),
    raw = Object.fromEntries(f);
  let path = "/contratos?view=config";
  try {
    if (raw.intent === "config") {
      if (a.role !== "ADMIN") return { error: "Acesso restrito." };
      const lines = (k: string) => [
        ...new Set(
          String(f.get(k) || "")
            .split(/\r?\n/)
            .map((x) => x.trim())
            .filter(Boolean),
        ),
      ];
      const config = configSchema.parse({
        ...raw,
        holidays: lines("holidays"),
        extras: lines("extras"),
        amendments: lines("amendments"),
      });
      await db.contractSettings.upsert({
        where: { id: 1 },
        create: { id: 1, config },
        update: { config },
      });
      revalidatePath("/contratos");
      return {
        success: "Regras salvas para novos pedidos e alterações de prazo.",
      };
    }
    const files = f
      .getAll("files")
      .filter((x): x is File => typeof x !== "string" && x.size > 0);
    if (
      files.length > 5 ||
      files.reduce((n, x) => n + x.size, 0) > 8388608 ||
      files.some((x) => x.size > 4194304)
    )
      throw new OperationError("Até 5 arquivos de 4 MB, com 8 MB no total.");
    const docs = await Promise.all(
      files.map(async (file) => {
        const content = new Uint8Array(await file.arrayBuffer()),
          mime = (await fileTypeFromBuffer(content))?.mime;
        if (
          !mime ||
          ![
            "application/pdf",
            "image/jpeg",
            "image/png",
            "image/webp",
          ].includes(mime)
        )
          throw new OperationError("Anexe PDF, JPEG, PNG ou WebP.");
        return { content, mime, name: file.name.slice(0, 180) };
      }),
    );
    const id = await db.$transaction(async (tx) => {
      let id: string;
      if (raw.intent === "create")
        id = (
          await createTask(
            tx,
            a,
            taskSchema.parse({
              ...raw,
              reasons: f.getAll("reasons"),
              subtypes: f.getAll("subtypes"),
              priority: f.has("priority"),
            }),
          )
        ).id;
      else {
        const input = changeSchema.parse(raw);
        id = input.id;
        await changeTask(tx, a, input);
      }
      for (const doc of docs)
        await tx.contractFile.create({ data: { contractId: id, ...doc } });
      return id;
    });
    path = "/contratos/" + id;
  } catch (e) {
    if (e instanceof z.ZodError)
      return {
        error:
          "Confira motivos, datas e prazos. A confecção deve anteceder a conferência.",
      };
    return actionError(e);
  }
  revalidatePath("/contratos", "layout");
  revalidatePath("/vistorias", "layout");
  revalidatePath("/imoveis", "layout");
  redirect(path);
}
