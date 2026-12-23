const repairEvents = new Set([
  "Link do proprietário gerado", "Proposta de reparo do proprietário",
  "Nova proposta de prazo solicitada", "Reparo confirmado pelo gestor",
  "Comprovações atualizadas", "Conclusão informada pelo proprietário",
  "Reparo do proprietário validado", "Condução retomada pela imobiliária",
  "Ordem interna aberta", "Ordem assumida", "Responsabilidade transferida",
]);

type Event = { action: string; details: string; createdAt: Date; isInternal: boolean; user: {name:string} | null };

export function reportHistory(logs: Event[], management: boolean) {
  return logs.filter(log => !log.isInternal || (management && repairEvents.has(log.action)))
    .reverse().map(log => ({
      action: log.action,
      details: log.action === "Link do proprietário gerado" ? "" : log.details,
      date: log.createdAt, author: log.user?.name ?? null,
    }));
}

export function photoRows<T extends {stage:"Antes" | "Depois"}>(photos:T[]) {
  const group = (stage:T["stage"]) => photos.filter(p => p.stage === stage)
    .map((photo, i) => ({ photo, number: i + 1 }));
  const before = group("Antes"), after = group("Depois");
  const pairs = Math.min(before.length, after.length);
  const rows = before.slice(0, pairs).map((item,i) => [item, after[i]]);
  const rest = [...before.slice(pairs), ...after.slice(pairs)];
  for (let i=0; i<rest.length; i+=2) rows.push(rest.slice(i,i+2));
  return rows;
}
