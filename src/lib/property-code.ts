export function propertyCodeLabel(code?: string | null) {
  const value = code?.trim();
  if (!value || value === "Indisponível") return "Sem COD";
  return /^COD\s+/i.test(value) ? value.replace(/^COD\s+/i, "COD ") : "COD " + value;
}

export function propertySearchTerm(input: string) {
  return input.trim().replace(/^COD\s+(?=\S)/i, "");
}
