"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { requireUser } from "@/lib/access";
import { managementRoles } from "@/lib/roles";
import { getDatabase } from "@/lib/db";
import { createPropertySchema, updatePropertySchema } from "@/lib/property-validation";
import { OperationError, type ActionFeedback } from "@/lib/ticket-write";
import type { NovabaseProperty } from "@/lib/novabase-catalog";

export type PropertyActionState = ActionFeedback & { property?: NovabaseProperty };

function propertyAddress(data: { street: string; number: string | null; complement: string | null; neighborhood: string | null; city: string }) {
  return [data.street, data.number, data.complement, data.neighborhood, data.city].filter(Boolean).join(", ");
}

function duplicateCode(error: unknown) {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return error.code === "P2010" && `${error.message} ${JSON.stringify(error.meta ?? {})}`.includes("23505");
  }
  return false;
}

function refreshProperty(id?: string) {
  revalidatePath("/ordens/nova");
  revalidatePath("/imoveis");
  if (id) revalidatePath(`/imoveis/${id}`);
}

export async function createNovabaseProperty(_: PropertyActionState, form: FormData): Promise<PropertyActionState> {
  await requireUser([...managementRoles,"GESTOR_CONTRATOS","RH"]);
  const parsed = createPropertySchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Confira o COD do imóvel, o logradouro e a cidade do imóvel." };
  const data = parsed.data;
  const code = data.code.trim();
  const address = propertyAddress(data);

  try {
    const [property] = await getDatabase().$queryRaw<NovabaseProperty[]>`
      INSERT INTO public.properties (
        code, code_normalized, address, property_street, property_number,
        property_complement, property_neighborhood, property_city
      ) VALUES (
        ${code}, ${code.toUpperCase()}, ${address}, ${data.street}, ${data.number},
        ${data.complement}, ${data.neighborhood}, ${data.city}
      )
      RETURNING id, code, address, property_street AS street,
        property_number AS number, property_complement AS complement,
        property_neighborhood AS neighborhood, property_city AS city
    `;
    refreshProperty(property.id);
    return { success: "Imóvel cadastrado no catálogo compartilhado.", property };
  } catch (error) {
    if (duplicateCode(error)) return { error: "Já existe um imóvel com esse COD no catálogo compartilhado." };
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2010") {
      const message = `${error.message} ${JSON.stringify(error.meta ?? {})}`;
      if (message.includes("23514")) return { error: "Selecione uma cidade válida." };
    }
    console.error("Falha ao cadastrar imóvel no catálogo compartilhado.", error);
    return { error: "Não foi possível cadastrar o imóvel. Tente novamente." };
  }
}

export async function updateNovabaseProperty(_: PropertyActionState, form: FormData): Promise<PropertyActionState> {
  await requireUser([...managementRoles,"RH"]);
  const parsed = updatePropertySchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Confira o COD do imóvel, o logradouro e a cidade do imóvel." };
  const { id, ...data } = parsed.data;
  const code = data.code.trim();
  const address = propertyAddress(data);

  try {
    const [property] = await getDatabase().$queryRaw<NovabaseProperty[]>`
      UPDATE public.properties SET
        code = ${code}, code_normalized = ${code.toUpperCase()}, address = ${address},
        property_street = ${data.street}, property_number = ${data.number},
        property_complement = ${data.complement}, property_neighborhood = ${data.neighborhood},
        property_city = ${data.city}
      WHERE id = ${id}::uuid
      RETURNING id, code, address, property_street AS street,
        property_number AS number, property_complement AS complement,
        property_neighborhood AS neighborhood, property_city AS city
    `;
    if (!property) throw new OperationError("O imóvel não está mais disponível no catálogo compartilhado.");
    refreshProperty(property.id);
    return { success: "Cadastro do imóvel atualizado no catálogo compartilhado.", property };
  } catch (error) {
    if (duplicateCode(error)) return { error: "Já existe um imóvel com esse COD no catálogo compartilhado." };
    if (error instanceof OperationError) return { error: error.message };
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2010") {
      const message = `${error.message} ${JSON.stringify(error.meta ?? {})}`;
      if (message.includes("23514")) return { error: "Selecione uma cidade válida." };
    }
    console.error("Falha ao atualizar imóvel no catálogo compartilhado.", error);
    return { error: "Não foi possível atualizar o imóvel. Tente novamente." };
  }
}
