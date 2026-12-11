BEGIN;
SET LOCAL search_path TO novo_gestor;

CREATE TYPE "novo_gestor"."PaymentDocument" AS ENUM (
  'SEM_DOCUMENTO',
  'NOTA_FISCAL',
  'RECIBO'
);

ALTER TABLE "novo_gestor"."Ticket"
  ADD COLUMN "scheduledStartAt" TIMESTAMP(3),
  ADD COLUMN "scheduledEndAt" TIMESTAMP(3),
  ADD COLUMN "paymentPayer" "novo_gestor"."Responsibility",
  ADD COLUMN "paymentDocument" "novo_gestor"."PaymentDocument",
  ADD COLUMN "paymentPaidAt" TIMESTAMP(3);

UPDATE "novo_gestor"."Ticket"
SET "scheduledStartAt" = "scheduledAt",
    "scheduledEndAt" = "scheduledAt"
WHERE "scheduledAt" IS NOT NULL;

COMMIT;
