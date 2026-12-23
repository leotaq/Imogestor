import { propertySearchTerm } from "./property-code";
import { Prisma } from "@/generated/prisma/client";
import { getDatabase } from "@/lib/db";

type QueryClient = Pick<Prisma.TransactionClient, "$queryRaw">;
export const propertySearchLimit = 30;

const propertySelection = Prisma.sql`
  SELECT id, code, address, property_street AS street,
    property_number AS number, property_complement AS complement,
    property_neighborhood AS neighborhood, property_city AS city
  FROM public.properties
`;

export type NovabaseProperty = {
  id: string;
  code: string;
  address: string;
  street: string | null;
  number: string | null;
  complement: string | null;
  neighborhood: string | null;
  city: string | null;
};
type NovabasePerson = { id: string; name: string; role: string; active: boolean };

export function getNovabaseProperties(ids: string[], db: QueryClient = getDatabase()) {
  if (!ids.length) return Promise.resolve([]);
  const uuids = ids.map((id) => Prisma.sql`${id}::uuid`);
  return db.$queryRaw<NovabaseProperty[]>`${propertySelection} WHERE id IN (${Prisma.join(uuids)})`;
}

export function searchNovabaseProperties(search: string, limit?: number, offset = 0) {
  const codeTerm = propertySearchTerm(search);
  const codePattern = `%${codeTerm.replace(/[!%_]/g, "!$&")}%`;
  const pattern = `%${search.replace(/[!%_]/g, "!$&")}%`;
  const filter = search
    ? Prisma.sql`WHERE code ILIKE ${codePattern} ESCAPE '!' OR code ILIKE ${pattern} ESCAPE '!' OR address ILIKE ${pattern} ESCAPE '!'`
    : Prisma.empty;
  const take = limit ? Prisma.sql`LIMIT ${limit}` : Prisma.empty;
  return getDatabase().$queryRaw<NovabaseProperty[]>`
    ${propertySelection}
    ${filter}
    ORDER BY code, id
    ${take}
    OFFSET ${offset}
  `;
}

export async function getNovabasePerson(id: string, db: QueryClient = getDatabase()) {
  const [person] = await getNovabasePeople([id], db);
  return person ?? null;
}

export function getNovabasePeople(ids: string[], db: QueryClient = getDatabase()) {
  // Legacy linked identities are only available in explicitly enabled local fixtures.
  if (!ids.length || process.env.NODE_ENV === "production" || process.env.LEGACY_TEAM !== "1") return Promise.resolve([]);
  const uuids = ids.map((id) => Prisma.sql`${id}::uuid`);
  return db.$queryRaw<NovabasePerson[]>`
    SELECT id, name, role, active FROM public.people WHERE id IN (${Prisma.join(uuids)})
  `;
}

export const accountIdentity = { name: true, sourcePersonId: true } as const;

export async function getAccountNames(accounts: { sourcePersonId: string | null }[]) {
  const ids = [...new Set(accounts.flatMap(({ sourcePersonId }) => sourcePersonId ? [sourcePersonId] : []))];
  const people = new Map((await getNovabasePeople(ids)).map(({ id, name }) => [id, name]));
  return (account: { name: string; sourcePersonId: string | null }) => ({
    name: account.sourcePersonId ? people.get(account.sourcePersonId) ?? "Pessoa indisponível" : account.name,
  });
}
