import { z } from "zod";

export const propertyCities = ["Taquara", "Parobé", "Igrejinha"] as const;

const propertyFields = {
  code: z.string().trim().min(1, "Informe o código SAMI.").max(80),
  street: z.string().trim().min(2, "Informe o logradouro.").max(120),
  number: z.string().trim().max(30).transform((value) => value || null),
  complement: z.string().trim().max(100).transform((value) => value || null),
  neighborhood: z.string().trim().max(100).transform((value) => value || null),
  city: z.enum(propertyCities),
};

export const createPropertySchema = z.object(propertyFields);
export const updatePropertySchema = z.object({ id: z.uuid(), ...propertyFields });

export type PropertyInput = z.infer<typeof createPropertySchema>;
