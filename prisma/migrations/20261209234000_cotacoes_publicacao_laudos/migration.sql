ALTER TABLE "Ticket"
  ALTER COLUMN "requesterId" DROP NOT NULL,
  ADD COLUMN "requesterName" TEXT,
  ADD COLUMN "requesterContact" TEXT,
  ADD COLUMN "approvalExpiresAt" TIMESTAMP(3),
  ADD COLUMN "approvalRecipient" TEXT,
  ADD COLUMN "finalizedAt" TIMESTAMP(3),
  ADD CONSTRAINT "Ticket_requester_present_check" CHECK ("requesterId" IS NOT NULL OR "requesterName" IS NOT NULL);

ALTER TABLE "Quote" ADD COLUMN "approvedBy" TEXT;
ALTER TABLE "TicketMedia" ALTER COLUMN "uploadedById" DROP NOT NULL;
ALTER TABLE "TicketLog" ADD COLUMN "ipAddress" INET;

CREATE TABLE "QuoteInvite" (
  "ticketId" TEXT NOT NULL REFERENCES "Ticket"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "providerId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "QuoteInvite_pkey" PRIMARY KEY ("ticketId","providerId")
);
CREATE INDEX "QuoteInvite_providerId_idx" ON "QuoteInvite"("providerId");

CREATE TABLE "PublicIntakeLimit" (
  "key" TEXT NOT NULL PRIMARY KEY,
  "count" INTEGER NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "PublicIntakeLimit_expiresAt_idx" ON "PublicIntakeLimit"("expiresAt");

CREATE INDEX "Quote_status_approvedAt_idx" ON "Quote"("status","approvedAt");
CREATE UNIQUE INDEX "Quote_single_approved_per_ticket" ON "Quote"("ticketId") WHERE "status" = 'APROVADO';

UPDATE "Ticket" AS ticket
SET "finalizedAt" = (
  SELECT MAX(log."createdAt") FROM "TicketLog" AS log
  WHERE log."ticketId" = ticket.id AND (log.action = 'Serviço validado'
    OR (log.action = 'Status atualizado' AND log.details LIKE '%→ Finalizado%'))
)
WHERE ticket.status = 'FINALIZADO';
