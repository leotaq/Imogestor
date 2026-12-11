ALTER TABLE "User" ADD COLUMN "sourcePersonId" UUID;

ALTER TABLE "Ticket"
    ALTER COLUMN "propertyId" DROP NOT NULL,
    ADD COLUMN "sourcePropertyId" UUID,
    ADD CONSTRAINT "Ticket_property_origin_check"
      CHECK (("propertyId" IS NOT NULL) <> ("sourcePropertyId" IS NOT NULL));

CREATE UNIQUE INDEX "User_sourcePersonId_key" ON "User"("sourcePersonId");
CREATE INDEX "Ticket_sourcePropertyId_createdAt_idx" ON "Ticket"("sourcePropertyId", "createdAt");
