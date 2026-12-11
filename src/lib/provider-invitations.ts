import { getDatabase } from "@/lib/db";
import { invitationDestination } from "@/lib/invitation-path";
import { accountIdentity, getNovabasePeople } from "@/lib/novabase-catalog";
import { openQuoteInvitation } from "@/lib/ticket-policy";

export type ProviderInvitation = {
  id: string;
  providerId: string;
  name: string;
  createdAt: string;
  link: string | null;
  whatsapp: string | null;
  hasQuote: boolean;
};

function publicInvitationUrl(invitationId: string) {
  const relative = invitationDestination(invitationId);
  const origin = process.env.PUBLIC_APP_URL || process.env.AUTH_URL;
  const url = origin ? URL.parse(relative, origin) : null;
  return url && (url.protocol === "https:" || url.protocol === "http:") ? url.href : relative;
}

export async function getProviderInvitations(ticketId: string, protocol: string) {
  const db = getDatabase();
  const [invites, quotes, open] = await Promise.all([
    db.quoteInvite.findMany({
      where: { ticketId }, orderBy: [{ createdAt: "desc" }, { invitationId: "asc" }],
      select: {
        providerId: true, invitationId: true, createdAt: true,
        provider: { select: { ...accountIdentity, active: true, phone: true } },
      },
    }),
    db.quote.findMany({
      where: { ticketId, status: { not: "RECUSADO" } }, select: { providerId: true }, distinct: ["providerId"],
    }),
    db.ticket.findFirst({ where: { id: ticketId, ...openQuoteInvitation }, select: { id: true } }),
  ]);
  const ids = [...new Set(invites.flatMap(({ provider }) => provider.sourcePersonId ? [provider.sourcePersonId] : []))];
  const people = new Map((await getNovabasePeople(ids)).map((person) => [person.id, person]));
  const quoted = new Set(quotes.map(({ providerId }) => providerId));
  const invitations: ProviderInvitation[] = invites.map(({ invitationId, providerId, provider, createdAt }) => {
    const person = provider.sourcePersonId ? people.get(provider.sourcePersonId) : undefined;
    const active = provider.active && (!provider.sourcePersonId || person?.active);
    const link = active && open ? publicInvitationUrl(invitationId) : null;
    const number = /^\+[1-9][0-9]{7,14}$/.test(provider.phone ?? "") ? provider.phone?.slice(1) : null;
    const name = person?.name ?? provider.name;
    const whatsapp = number && link && URL.canParse(link)
      ? `https://wa.me/${number}?text=${encodeURIComponent(`Olá, ${name}! Você foi convidado a enviar um orçamento para a ordem ${protocol} no Novo Gestor. Entre com sua conta para acessar: ${link}`)}`
      : null;
    return {
      id: invitationId, providerId, name, createdAt: createdAt.toISOString(), link, whatsapp,
      hasQuote: quoted.has(providerId),
    };
  });
  return { invitations, open: Boolean(open) };
}
