BEGIN;
SET LOCAL search_path = novo_gestor, pg_catalog;
-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'GESTOR_CONTRATOS';

-- CreateTable
CREATE TABLE "ContractTask" (
    "id" UUID NOT NULL,
    "number" SERIAL NOT NULL,
    "propertyId" UUID NOT NULL,
    "requesterId" TEXT NOT NULL,
    "managerId" TEXT,
    "reasons" TEXT[],
    "subtypes" TEXT[],
    "other" TEXT NOT NULL,
    "details" JSONB NOT NULL,
    "priority" BOOLEAN NOT NULL DEFAULT false,
    "stage" TEXT NOT NULL DEFAULT 'received',
    "delivery" TEXT NOT NULL,
    "draftDue" TEXT NOT NULL,
    "reviewDue" TEXT NOT NULL,
    "visitDue" TEXT NOT NULL,
    "visitPlan" TEXT NOT NULL,
    "inspectionId" UUID,
    "waiver" TEXT NOT NULL DEFAULT '',
    "signed" TEXT,
    "delivered" TEXT,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContractTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContractEvent" (
    "id" UUID NOT NULL,
    "contractId" UUID NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorRole" "Role" NOT NULL,
    "title" TEXT NOT NULL,
    "note" TEXT NOT NULL,
    "stage" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContractEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContractFile" (
    "id" UUID NOT NULL,
    "contractId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "content" BYTEA NOT NULL,

    CONSTRAINT "ContractFile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContractSettings" (
    "id" INTEGER NOT NULL,
    "config" JSONB NOT NULL,

    CONSTRAINT "ContractSettings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ContractTask_number_key" ON "ContractTask"("number");

-- CreateIndex
CREATE UNIQUE INDEX "ContractTask_inspectionId_key" ON "ContractTask"("inspectionId");

-- CreateIndex
CREATE INDEX "ContractTask_propertyId_delivery_idx" ON "ContractTask"("propertyId", "delivery");

-- CreateIndex
CREATE INDEX "ContractTask_stage_delivery_idx" ON "ContractTask"("stage", "delivery");

-- CreateIndex
CREATE INDEX "ContractEvent_contractId_createdAt_idx" ON "ContractEvent"("contractId", "createdAt");

-- CreateIndex
CREATE INDEX "ContractFile_contractId_idx" ON "ContractFile"("contractId");

-- AddForeignKey
ALTER TABLE "ContractEvent" ADD CONSTRAINT "ContractEvent_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "ContractTask"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContractFile" ADD CONSTRAINT "ContractFile_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "ContractTask"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ContractTask"
 ADD FOREIGN KEY ("inspectionId") REFERENCES "Inspection"(id),
 ADD FOREIGN KEY ("requesterId") REFERENCES "User"(id),
 ADD FOREIGN KEY ("managerId") REFERENCES "User"(id),
 ADD CHECK ("draftDue" <= "reviewDue" AND "reviewDue" <= delivery AND "visitDue" <= delivery),
 ADD CHECK (("visitPlan"='linked') = ("inspectionId" IS NOT NULL)),
 ADD CHECK (stage <> 'done' OR (signed IS NOT NULL AND delivered IS NOT NULL AND delivered >= signed));
ALTER TABLE "ContractEvent" ADD FOREIGN KEY ("actorId") REFERENCES "User"(id);
COMMIT;
