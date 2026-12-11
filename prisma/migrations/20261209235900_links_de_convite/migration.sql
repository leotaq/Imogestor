ALTER TABLE "QuoteInvite"
  ADD COLUMN "invitationId" UUID NOT NULL DEFAULT gen_random_uuid();

CREATE UNIQUE INDEX "QuoteInvite_invitationId_key" ON "QuoteInvite"("invitationId");
