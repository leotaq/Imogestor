import "dotenv/config";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import type { Prisma } from "../src/generated/prisma/client";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "../src/lib/password";
import { minPasswordLength, maxPasswordLength, newPasswordSchema } from "../src/lib/credentials";

const users = [
  { id: "demo-admin", name: "Ana Ribeiro", email: "admin@novogestor.example", phone: "+5500000000001", document: "00000000001", role: "ADMIN" },
  { id: "demo-gestor", name: "Lucas Martins", email: "gestor@novogestor.example", phone: "+5500000000002", document: "00000000002", role: "GESTOR" },
  { id: "demo-inquilina", name: "Beatriz Almeida", email: "solicitante@novogestor.example", phone: "+5500000000003", document: "00000000003", role: "SOLICITANTE" },
  { id: "demo-inquilino", name: "Rafael Nunes", email: "rafael@novogestor.example", phone: "+5500000000004", document: "00000000004", role: "SOLICITANTE" },
  { id: "demo-proprietaria", name: "Marina Torres", email: "proprietario@novogestor.example", phone: "+5500000000005", document: "00000000005", role: "PROPRIETARIO" },
  { id: "demo-hidraulica", name: "Paulo Mendes", email: "prestador@novogestor.example", phone: "+5500000000006", document: "00000000006", role: "PRESTADOR", specialties: ["HIDRAULICA", "ESTRUTURAL", "OUTROS"] },
  { id: "demo-eletrica", name: "Juliana Costa", email: "juliana@novogestor.example", phone: "+5500000000007", document: "00000000007", role: "PRESTADOR", specialties: ["ELETRICA", "ELETRODOMESTICOS", "PINTURA"] },
  { id: "demo-eletro", name: "Fernanda Lima", email: "fernanda@novogestor.example", phone: "+5500000000008", document: "00000000008", role: "PRESTADOR", specialties: ["ELETRODOMESTICOS"] },
] satisfies Omit<Prisma.UserCreateManyInput, "passwordHash">[];

const properties = [
  { id: "demo-apartamento", code: "IM-1001", title: "Apartamento 52 · Edifício Manacá", address: "Rua dos Ipês, 120, ap. 52", neighborhood: "Cambuí", city: "Campinas", state: "SP", zipCode: "13024-000", type: "RESIDENCIAL", ownerId: "demo-proprietaria", tenantId: "demo-inquilina" },
  { id: "demo-loja", code: "IM-1002", title: "Loja 03 · Galeria Horizonte", address: "Avenida das Paineiras, 480, loja 03", neighborhood: "Centro", city: "Campinas", state: "SP", zipCode: "13010-000", type: "COMERCIAL", ownerId: "demo-proprietaria", tenantId: "demo-inquilino" },
  { id: "demo-casa", code: "IM-1003", title: "Casa 08 · Vila das Acácias", address: "Rua das Acácias, 86, casa 08", neighborhood: "Jardim Proença", city: "Campinas", state: "SP", zipCode: "13100-000", type: "RESIDENCIAL", ownerId: "demo-proprietaria" },
] satisfies Prisma.PropertyCreateManyInput[];

type TicketFixture = Pick<Prisma.TicketCreateManyInput,
  "propertyId" | "requesterId" | "assignedProviderId" | "category" | "urgency" | "responsibility"
> & {
  description: string;
  status: NonNullable<Prisma.TicketCreateManyInput["status"]>;
  daysAgo: number;
  slaInDays: number;
  event?: { action: string; details: string; userId: string };
};

const tickets: TicketFixture[] = [
  {
    propertyId: "demo-apartamento", requesterId: "demo-inquilina",
    category: "HIDRAULICA", urgency: "ALTA", status: "NOVO_CHAMADO", daysAgo: 1, slaInDays: 1,
    description: "O sifão da pia da cozinha começou a vazar. A água se acumula dentro do armário sempre que a torneira é aberta.",
  },
  {
    propertyId: "demo-loja", requesterId: "demo-inquilino",
    category: "ELETRICA", urgency: "ALTA", responsibility: "PROPRIETARIO", status: "EM_COTACAO", daysAgo: 4, slaInDays: -1,
    description: "As luminárias do corredor piscam durante o expediente e o disjuntor do circuito desarmou duas vezes.",
    event: { action: "Cotação solicitada", details: "Foi solicitada avaliação do circuito e dos pontos de iluminação.", userId: "demo-gestor" },
  },
  {
    propertyId: "demo-apartamento", requesterId: "demo-inquilina",
    category: "ELETRODOMESTICOS", urgency: "MEDIA", responsibility: "PROPRIETARIO", status: "AGUARDANDO_APROVACAO", daysAgo: 6, slaInDays: 2,
    description: "O exaustor da cozinha liga, mas a hélice não gira. O equipamento faz parte do inventário do imóvel.",
    event: { action: "Orçamentos enviados", details: "Dois orçamentos foram encaminhados para análise da proprietária.", userId: "demo-gestor" },
  },
  {
    propertyId: "demo-casa", requesterId: "demo-proprietaria", assignedProviderId: "demo-hidraulica",
    category: "ESTRUTURAL", urgency: "ALTA", responsibility: "PROPRIETARIO", status: "APROVADO_AGENDAMENTO", daysAgo: 9, slaInDays: 3,
    description: "A parede da garagem apresenta infiltração após chuvas fortes; é necessário revisar a vedação externa.",
    event: { action: "Orçamento aprovado", details: "A proprietária autorizou o serviço de vedação. A visita está pendente de agendamento.", userId: "demo-proprietaria" },
  },
  {
    propertyId: "demo-loja", requesterId: "demo-inquilino", assignedProviderId: "demo-hidraulica",
    category: "HIDRAULICA", urgency: "EMERGENCIAL", responsibility: "CONDOMINIO", status: "EM_EXECUCAO", daysAgo: 2, slaInDays: 0,
    description: "O ralo do depósito retorna água quando a unidade vizinha usa a pia; as lojas compartilham a coluna de esgoto.",
    event: { action: "Execução iniciada", details: "A equipe iniciou a inspeção e a desobstrução da coluna comum.", userId: "demo-hidraulica" },
  },
  {
    propertyId: "demo-apartamento", requesterId: "demo-inquilina", assignedProviderId: "demo-eletrica",
    category: "PINTURA", urgency: "BAIXA", responsibility: "INQUILINO", status: "CONCLUIDO_VALIDACAO", daysAgo: 12, slaInDays: 2,
    description: "O quarto precisa de retoque de pintura nos pontos de fixação deixados após a retirada das prateleiras.",
    event: { action: "Serviço entregue para avaliação", details: "O prestador informou a conclusão dos retoques e aguarda a vistoria.", userId: "demo-eletrica" },
  },
  {
    propertyId: "demo-casa", requesterId: "demo-proprietaria", assignedProviderId: "demo-eletrica",
    category: "ELETRICA", urgency: "ALTA", responsibility: "PROPRIETARIO", status: "FINALIZADO", daysAgo: 17, slaInDays: -8,
    description: "A tomada da área de serviço apresentava mau contato. A proprietária solicitou a troca e revisão do terminal.",
    event: { action: "Serviço validado", details: "A tomada foi substituída e o teste de carga confirmou o funcionamento.", userId: "demo-gestor" },
  },
  {
    propertyId: "demo-loja", requesterId: "demo-inquilino",
    category: "OUTROS", urgency: "BAIXA", status: "CANCELADO", daysAgo: 8, slaInDays: -2,
    description: "O controle do portão da galeria deixou de funcionar no início da manhã.",
    event: { action: "Chamado cancelado", details: "Motivo: a portaria trocou a bateria do controle e restabeleceu o acesso.", userId: "demo-gestor" },
  },
];

type QuoteFixture = {
  ticket: number;
  providerId: string;
  labor: number;
  material: number;
  estimatedDays: number;
  warrantyDays: number;
  description: string;
  status: NonNullable<Prisma.QuoteCreateManyInput["status"]>;
};

const quotes: QuoteFixture[] = [
  { ticket: 3, providerId: "demo-eletrica", labor: 180, material: 245, estimatedDays: 2, warrantyDays: 90, description: "Troca do motor e teste do exaustor.", status: "ENVIADO_PROPRIETARIO" },
  { ticket: 3, providerId: "demo-eletro", labor: 150, material: 110, estimatedDays: 3, warrantyDays: 30, description: "Reparo do motor existente e troca do capacitor.", status: "ENVIADO_PROPRIETARIO" },
  { ticket: 4, providerId: "demo-hidraulica", labor: 630, material: 420, estimatedDays: 3, warrantyDays: 180, description: "Remoção do selante antigo e aplicação de vedação externa.", status: "APROVADO" },
  { ticket: 5, providerId: "demo-hidraulica", labor: 390, material: 80, estimatedDays: 1, warrantyDays: 30, description: "Inspeção e desobstrução da coluna de esgoto.", status: "APROVADO" },
  { ticket: 6, providerId: "demo-eletrica", labor: 210, material: 85, estimatedDays: 1, warrantyDays: 90, description: "Preparação da parede e retoque de pintura no quarto.", status: "APROVADO" },
  { ticket: 7, providerId: "demo-eletrica", labor: 140, material: 68, estimatedDays: 1, warrantyDays: 90, description: "Substituição da tomada e teste de carga.", status: "APROVADO" },
];

async function main() {
  const database = z.url().safeParse(process.env.DEMO_DATABASE_URL);
  if (!database.success || !["localhost", "127.0.0.1", "[::1]"].includes(new URL(database.data).hostname)) {
    throw new Error("O seed exige DEMO_DATABASE_URL apontando para um banco local descartável.");
  }
  const password = newPasswordSchema.safeParse(process.env.DEMO_PASSWORD);
  if (!password.success) {
    throw new Error(`Configure DEMO_PASSWORD com ${minPasswordLength} a ${maxPasswordLength} caracteres no ambiente local.`);
  }

  const schema = new URL(database.data).searchParams.get("schema") ?? "public";
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: database.data }, { schema }) });
  const today = Date.now();
  const year = new Date(today).getUTCFullYear();
  const atDay = (offset: number) => new Date(today + offset * 86_400_000);

  try {
    const demoUsers = await Promise.all(users.map(async (user) => ({
      ...user,
      passwordHash: await hashPassword(password.data),
    })));

    await db.$transaction(async (tx) => {
      await tx.user.createMany({ data: demoUsers, skipDuplicates: true });
      await tx.property.createMany({ data: properties, skipDuplicates: true });

      const ticketData = tickets.map(({ daysAgo, slaInDays, event, ...ticket }, index) => {
        const sequence = String(index + 1).padStart(4, "0");
        const id = `demo-os-${sequence}`;
        const createdAt = atDay(-daysAgo);
        return {
          ticket: {
            ...ticket, id, protocol: `OS-${year}-${sequence}`, createdAt,
            updatedAt: event ? atDay(1 - daysAgo) : createdAt,
            slaDeadline: atDay(slaInDays),
            approvalToken: ticket.status === "AGUARDANDO_APROVACAO" ? randomBytes(32).toString("hex") : null,
          },
          logs: [
            { id: `${id}-abertura`, ticketId: id, userId: ticket.requesterId, action: "Chamado aberto", details: ticket.description, createdAt },
            ...(event ? [{ id: `${id}-atualizacao`, ticketId: id, ...event, createdAt: atDay(1 - daysAgo) }] : []),
          ],
        };
      });

      await tx.ticket.createMany({ data: ticketData.map(({ ticket }) => ticket), skipDuplicates: true });
      await tx.ticketLog.createMany({ data: ticketData.flatMap(({ logs }) => logs), skipDuplicates: true });
      await tx.quote.createMany({
        data: quotes.map(({ ticket, labor, material, ...quote }, index) => {
          const approved = quote.status === "APROVADO";
          const fixture = ticketData[ticket - 1];
          return {
            ...quote, id: `demo-orcamento-${index + 1}`, ticketId: fixture.ticket.id,
            laborCost: labor, materialCost: material, totalCost: labor + material,
            approvedAt: approved ? atDay(-tickets[ticket - 1].daysAgo + 1) : null,
            approvalIp: approved ? "192.0.2.10" : null,
          };
        }),
        skipDuplicates: true,
      });
    });

    console.info("Carga de demonstração concluída com 8 usuários, 3 imóveis e 8 ordens de serviço.");
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error("Não foi possível carregar os dados de demonstração.", error);
  process.exitCode = 1;
});
