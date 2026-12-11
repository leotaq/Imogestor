ALTER TABLE "Ticket" ADD COLUMN "scheduledAt" TIMESTAMP(3);

CREATE TABLE "TicketSequence" (
    "year" INTEGER NOT NULL,
    "value" INTEGER NOT NULL,
    CONSTRAINT "TicketSequence_pkey" PRIMARY KEY ("year")
);
