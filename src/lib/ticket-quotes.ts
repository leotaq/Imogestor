import { getDatabase } from "@/lib/db";
import { accountIdentity, getAccountNames } from "@/lib/novabase-catalog";
import { managesTickets, ticketScope, type Actor } from "@/lib/ticket-policy";

export async function getTicketQuotes(user: Actor, id: string) {
  if (user.role === "ATENDENTE") return [];
  const staff = managesTickets(user);
  const quotes = await getDatabase().quote.findMany({
    where: {
      ticketId: id,
      ticket: ticketScope(user),
      ...(user.role === "PRESTADOR" ? { providerId: user.id } : staff ? {} : { status: "APROVADO" as const }),
    },
    orderBy: [{ totalCost: "asc" }, { id: "asc" }],
    include: { provider: { select: accountIdentity } },
  });
  const nameOf = await getAccountNames(quotes.map(({ provider }) => provider));
  return quotes.map((quote) => ({
    id: quote.id, provider: nameOf(quote.provider).name, labor: quote.laborCost.toString(),
    material: quote.materialCost.toString(), total: quote.totalCost.toString(), estimatedDays: quote.estimatedDays,
    warrantyDays: quote.warrantyDays, description: quote.description, status: quote.status,
  }));
}
