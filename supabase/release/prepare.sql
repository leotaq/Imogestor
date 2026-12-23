-- Fresh installation only. No live table is dropped or cleared.
BEGIN;
CREATE SCHEMA imogestor_stage;
SET LOCAL search_path = imogestor_stage, pg_catalog;
REVOKE ALL ON SCHEMA imogestor_stage FROM PUBLIC, anon, authenticated, service_role;
-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ADMIN', 'GESTOR', 'GESTOR_PATRIMONIAL', 'VISTORIADOR', 'GESTOR_CONTRATOS', 'ATENDENTE', 'SOLICITANTE', 'PROPRIETARIO', 'PRESTADOR');

-- CreateEnum
CREATE TYPE "PropertyType" AS ENUM ('RESIDENCIAL', 'COMERCIAL');

-- CreateEnum
CREATE TYPE "TicketCategory" AS ENUM ('HIDRAULICA', 'ELETRICA', 'PINTURA', 'ESTRUTURAL', 'ELETRODOMESTICOS', 'OUTROS');

-- CreateEnum
CREATE TYPE "Urgency" AS ENUM ('BAIXA', 'MEDIA', 'ALTA', 'EMERGENCIAL');

-- CreateEnum
CREATE TYPE "Responsibility" AS ENUM ('PROPRIETARIO', 'INQUILINO', 'CONDOMINIO');

-- CreateEnum
CREATE TYPE "RequesterType" AS ENUM ('PROPRIETARIO', 'INQUILINO');

-- CreateEnum
CREATE TYPE "PaymentDocument" AS ENUM ('SEM_DOCUMENTO', 'NOTA_FISCAL', 'RECIBO');

-- CreateEnum
CREATE TYPE "TicketStatus" AS ENUM ('NOVO_CHAMADO', 'EM_COTACAO', 'AGUARDANDO_APROVACAO', 'APROVADO_AGENDAMENTO', 'EM_EXECUCAO', 'CONCLUIDO_VALIDACAO', 'FINALIZADO', 'CANCELADO');

-- CreateEnum
CREATE TYPE "QuoteStatus" AS ENUM ('PENDENTE', 'ENVIADO_PROPRIETARIO', 'APROVADO', 'RECUSADO');

-- CreateEnum
CREATE TYPE "MediaType" AS ENUM ('IMAGE', 'VIDEO', 'DOCUMENT');

-- CreateEnum
CREATE TYPE "MediaStage" AS ENUM ('ABERTURA', 'ORCAMENTO', 'EXECUCAO_ANTES', 'EXECUCAO_DEPOIS');

-- CreateEnum
CREATE TYPE "InspectionType" AS ENUM ('OCUPACAO', 'DESOCUPACAO', 'REVISTORIA', 'FOTOGRAFICA', 'CONHECIMENTO');

-- CreateEnum
CREATE TYPE "InspectionStatus" AS ENUM ('SOLICITADA', 'AGENDADA', 'REAGENDAR', 'REALIZADA', 'FINALIZADA', 'CANCELADA');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "sourcePersonId" UUID,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "username" TEXT,
    "phone" TEXT,
    "document" TEXT,
    "passwordHash" TEXT NOT NULL,
    "sessionVersion" INTEGER NOT NULL DEFAULT 0,
    "role" "Role" NOT NULL,
    "roles" "Role"[] DEFAULT ARRAY[]::"Role"[],
    "specialties" "TicketCategory"[] DEFAULT ARRAY[]::"TicketCategory"[],
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Property" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "neighborhood" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "state" CHAR(2) NOT NULL,
    "zipCode" TEXT NOT NULL,
    "type" "PropertyType" NOT NULL,
    "ownerId" TEXT NOT NULL,
    "tenantId" TEXT,

    CONSTRAINT "Property_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Contact" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "kind" "RequesterType" NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Contact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TicketAssignment" (
    "ticketId" TEXT NOT NULL,
    "managerId" TEXT NOT NULL,
    "revision" UUID NOT NULL,
    "unread" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "TicketAssignment_pkey" PRIMARY KEY ("ticketId")
);

-- CreateTable
CREATE TABLE "Ticket" (
    "trackingKey" TEXT,
    "deletedAt" TIMESTAMP(3),
    "contactId" UUID,
    "id" TEXT NOT NULL,
    "protocol" TEXT NOT NULL,
    "propertyId" TEXT,
    "sourcePropertyId" UUID,
    "requesterId" TEXT,
    "requesterName" TEXT,
    "requesterContact" TEXT,
    "requesterType" "RequesterType",
    "assignedProviderId" TEXT,
    "category" "TicketCategory" NOT NULL,
    "urgency" "Urgency" NOT NULL,
    "responsibility" "Responsibility",
    "description" TEXT NOT NULL,
    "status" "TicketStatus" NOT NULL DEFAULT 'NOVO_CHAMADO',
    "slaDeadline" TIMESTAMP(3) NOT NULL,
    "scheduledAt" TIMESTAMP(3),
    "scheduledStartAt" TIMESTAMP(3),
    "scheduledEndAt" TIMESTAMP(3),
    "paymentPayer" "Responsibility",
    "paymentDocument" "PaymentDocument",
    "paymentPaidAt" TIMESTAMP(3),
    "approvalToken" TEXT,
    "approvalExpiresAt" TIMESTAMP(3),
    "approvalRecipient" TEXT,
    "finalizedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Ticket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuoteInvite" (
    "invitationId" UUID NOT NULL DEFAULT gen_random_uuid(),
    "ticketId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuoteInvite_pkey" PRIMARY KEY ("ticketId","providerId")
);

-- CreateTable
CREATE TABLE "PublicIntakeLimit" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PublicIntakeLimit_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "TicketSequence" (
    "year" INTEGER NOT NULL,
    "value" INTEGER NOT NULL,

    CONSTRAINT "TicketSequence_pkey" PRIMARY KEY ("year")
);

-- CreateTable
CREATE TABLE "Quote" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "laborCost" DECIMAL(12,2) NOT NULL,
    "materialCost" DECIMAL(12,2) NOT NULL,
    "totalCost" DECIMAL(12,2) NOT NULL,
    "estimatedDays" INTEGER NOT NULL,
    "warrantyDays" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "status" "QuoteStatus" NOT NULL DEFAULT 'PENDENTE',
    "approvedAt" TIMESTAMP(3),
    "approvalIp" INET,
    "approvedBy" TEXT,

    CONSTRAINT "Quote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TicketMedia" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "fileType" "MediaType" NOT NULL,
    "stage" "MediaStage" NOT NULL,
    "uploadedById" TEXT,

    CONSTRAINT "TicketMedia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FinancialDocument" (
    "id" UUID NOT NULL,
    "ticketId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "kind" "PaymentDocument" NOT NULL,
    "mime" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT "FinancialDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MediaBlob" (
    "key" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MediaBlob_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "TicketLog" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "userId" TEXT,
    "action" TEXT NOT NULL,
    "details" TEXT NOT NULL,
    "isInternal" BOOLEAN NOT NULL DEFAULT false,
    "actorRole" "Role",
    "ipAddress" INET,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TicketLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NoticeFlag" (
    "key" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "priority" BOOLEAN NOT NULL DEFAULT false,
    "read" BOOLEAN NOT NULL DEFAULT false,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "dismissed" BOOLEAN NOT NULL DEFAULT false,
    "actorId" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NoticeFlag_pkey" PRIMARY KEY ("scope","key")
);

-- CreateTable
CREATE TABLE "NoticeSettings" (
    "scope" TEXT NOT NULL,
    "config" JSONB NOT NULL,

    CONSTRAINT "NoticeSettings_pkey" PRIMARY KEY ("scope")
);

-- CreateTable
CREATE TABLE "OwnerRepair" (
    "ticketId" TEXT NOT NULL,
    "phase" TEXT NOT NULL,
    "revision" TEXT NOT NULL,
    "linkHash" TEXT,
    "expires" TIMESTAMP(3),
    "owner" TEXT,
    "phone" TEXT,
    "executor" TEXT,
    "access" TEXT,
    "proposed" TIMESTAMP(3),
    "deadline" TIMESTAMP(3),
    "requirements" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "photoIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OwnerRepair_pkey" PRIMARY KEY ("ticketId")
);

-- CreateTable
CREATE TABLE "InternalOrder" (
    "ticketId" TEXT NOT NULL,
    "participants" JSONB NOT NULL,
    "revision" TEXT NOT NULL,

    CONSTRAINT "InternalOrder_pkey" PRIMARY KEY ("ticketId")
);

-- CreateTable
CREATE TABLE "WarrantyClaim" (
    "ticketId" TEXT NOT NULL,
    "quoteId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WarrantyClaim_pkey" PRIMARY KEY ("ticketId")
);

-- CreateTable
CREATE TABLE "PropertyEvent" (
    "id" UUID NOT NULL,
    "propertyId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "occurredOn" TEXT NOT NULL,
    "room" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "ticketId" TEXT,
    "resolvesId" UUID,
    "authorId" TEXT NOT NULL,
    "authorRole" "Role",
    "inspectionId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PropertyEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TechnicalReview" (
    "ticketId" TEXT NOT NULL,
    "phase" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "outcome" TEXT,
    "revision" UUID NOT NULL,
    "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TechnicalReview_pkey" PRIMARY KEY ("ticketId")
);

-- CreateTable
CREATE TABLE "InspectionSequence" (
    "year" INTEGER NOT NULL,
    "value" INTEGER NOT NULL,

    CONSTRAINT "InspectionSequence_pkey" PRIMARY KEY ("year")
);

-- CreateTable
CREATE TABLE "Inspection" (
    "id" UUID NOT NULL,
    "protocol" TEXT NOT NULL,
    "propertyId" UUID NOT NULL,
    "type" "InspectionType" NOT NULL,
    "status" "InspectionStatus" NOT NULL DEFAULT 'SOLICITADA',
    "requesterId" TEXT NOT NULL,
    "requesterRole" "Role" NOT NULL,
    "inspectorId" TEXT,
    "relatedId" UUID,
    "reference" TEXT NOT NULL DEFAULT '',
    "instructions" TEXT NOT NULL DEFAULT '',
    "accessNotes" TEXT NOT NULL DEFAULT '',
    "desiredBy" TIMESTAMP(3),
    "keyPickup" TEXT NOT NULL DEFAULT '',
    "accessContact" TEXT NOT NULL DEFAULT '',
    "priority" BOOLEAN NOT NULL DEFAULT false,
    "performedAt" TIMESTAMP(3),
    "requiresPhotos" BOOLEAN NOT NULL DEFAULT false,
    "scheduledStart" TIMESTAMP(3),
    "scheduledEnd" TIMESTAMP(3),
    "revision" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Inspection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InspectionReport" (
    "id" UUID NOT NULL,
    "inspectionId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "authorId" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "rooms" JSONB NOT NULL,
    "photoKeys" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InspectionReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InspectionPhoto" (
    "key" TEXT NOT NULL,
    "inspectionId" UUID NOT NULL,
    "uploaderId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InspectionPhoto_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "InspectionEvent" (
    "id" UUID NOT NULL,
    "inspectionId" UUID NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorRole" "Role" NOT NULL,
    "action" TEXT NOT NULL,
    "note" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InspectionEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InspectionNotice" (
    "id" UUID NOT NULL,
    "eventId" UUID NOT NULL,
    "recipientId" TEXT NOT NULL,
    "recipientRole" "Role" NOT NULL,
    "message" TEXT NOT NULL,
    "readAt" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3),
    "sentById" TEXT,
    "supersededAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InspectionNotice_pkey" PRIMARY KEY ("id")
);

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
CREATE UNIQUE INDEX "User_sourcePersonId_key" ON "User"("sourcePersonId");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

-- CreateIndex
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "User_document_key" ON "User"("document");

-- CreateIndex
CREATE UNIQUE INDEX "Property_code_key" ON "Property"("code");

-- CreateIndex
CREATE INDEX "Property_ownerId_idx" ON "Property"("ownerId");

-- CreateIndex
CREATE INDEX "Property_tenantId_idx" ON "Property"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "Contact_kind_phone_nameKey_key" ON "Contact"("kind", "phone", "nameKey");

-- CreateIndex
CREATE INDEX "TicketAssignment_managerId_unread_idx" ON "TicketAssignment"("managerId", "unread");

-- CreateIndex
CREATE UNIQUE INDEX "Ticket_protocol_key" ON "Ticket"("protocol");

-- CreateIndex
CREATE UNIQUE INDEX "Ticket_approvalToken_key" ON "Ticket"("approvalToken");

-- CreateIndex
CREATE INDEX "Ticket_propertyId_createdAt_idx" ON "Ticket"("propertyId", "createdAt");

-- CreateIndex
CREATE INDEX "Ticket_sourcePropertyId_createdAt_idx" ON "Ticket"("sourcePropertyId", "createdAt");

-- CreateIndex
CREATE INDEX "Ticket_requesterId_idx" ON "Ticket"("requesterId");

-- CreateIndex
CREATE INDEX "Ticket_assignedProviderId_idx" ON "Ticket"("assignedProviderId");

-- CreateIndex
CREATE INDEX "Ticket_status_slaDeadline_idx" ON "Ticket"("status", "slaDeadline");

-- CreateIndex
CREATE INDEX "Ticket_contactId_idx" ON "Ticket"("contactId");

-- CreateIndex
CREATE INDEX "Ticket_trackingKey_idx" ON "Ticket"("trackingKey");

-- CreateIndex
CREATE UNIQUE INDEX "QuoteInvite_invitationId_key" ON "QuoteInvite"("invitationId");

-- CreateIndex
CREATE INDEX "QuoteInvite_providerId_idx" ON "QuoteInvite"("providerId");

-- CreateIndex
CREATE INDEX "PublicIntakeLimit_expiresAt_idx" ON "PublicIntakeLimit"("expiresAt");

-- CreateIndex
CREATE INDEX "Quote_ticketId_status_idx" ON "Quote"("ticketId", "status");

-- CreateIndex
CREATE INDEX "Quote_providerId_idx" ON "Quote"("providerId");

-- CreateIndex
CREATE INDEX "Quote_status_approvedAt_idx" ON "Quote"("status", "approvedAt");

-- CreateIndex
CREATE INDEX "TicketMedia_ticketId_stage_idx" ON "TicketMedia"("ticketId", "stage");

-- CreateIndex
CREATE INDEX "TicketMedia_uploadedById_idx" ON "TicketMedia"("uploadedById");

-- CreateIndex
CREATE INDEX "FinancialDocument_ticketId_createdAt_idx" ON "FinancialDocument"("ticketId", "createdAt");

-- CreateIndex
CREATE INDEX "FinancialDocument_providerId_idx" ON "FinancialDocument"("providerId");

-- CreateIndex
CREATE INDEX "TicketLog_ticketId_createdAt_idx" ON "TicketLog"("ticketId", "createdAt");

-- CreateIndex
CREATE INDEX "TicketLog_userId_idx" ON "TicketLog"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "OwnerRepair_linkHash_key" ON "OwnerRepair"("linkHash");

-- CreateIndex
CREATE INDEX "WarrantyClaim_quoteId_idx" ON "WarrantyClaim"("quoteId");

-- CreateIndex
CREATE UNIQUE INDEX "PropertyEvent_resolvesId_key" ON "PropertyEvent"("resolvesId");

-- CreateIndex
CREATE UNIQUE INDEX "PropertyEvent_inspectionId_key" ON "PropertyEvent"("inspectionId");

-- CreateIndex
CREATE INDEX "PropertyEvent_propertyId_occurredOn_createdAt_idx" ON "PropertyEvent"("propertyId", "occurredOn", "createdAt");

-- CreateIndex
CREATE INDEX "TechnicalReview_phase_idx" ON "TechnicalReview"("phase");

-- CreateIndex
CREATE UNIQUE INDEX "Inspection_protocol_key" ON "Inspection"("protocol");

-- CreateIndex
CREATE INDEX "Inspection_propertyId_createdAt_idx" ON "Inspection"("propertyId", "createdAt");

-- CreateIndex
CREATE INDEX "Inspection_inspectorId_status_scheduledStart_idx" ON "Inspection"("inspectorId", "status", "scheduledStart");

-- CreateIndex
CREATE INDEX "Inspection_status_scheduledStart_idx" ON "Inspection"("status", "scheduledStart");

-- CreateIndex
CREATE UNIQUE INDEX "InspectionReport_inspectionId_version_key" ON "InspectionReport"("inspectionId", "version");

-- CreateIndex
CREATE INDEX "InspectionPhoto_inspectionId_idx" ON "InspectionPhoto"("inspectionId");

-- CreateIndex
CREATE INDEX "InspectionEvent_inspectionId_createdAt_idx" ON "InspectionEvent"("inspectionId", "createdAt");

-- CreateIndex
CREATE INDEX "InspectionNotice_recipientId_recipientRole_readAt_idx" ON "InspectionNotice"("recipientId", "recipientRole", "readAt");

-- CreateIndex
CREATE UNIQUE INDEX "InspectionNotice_eventId_recipientId_recipientRole_key" ON "InspectionNotice"("eventId", "recipientId", "recipientRole");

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
ALTER TABLE "Property" ADD CONSTRAINT "Property_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Property" ADD CONSTRAINT "Property_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TicketAssignment" ADD CONSTRAINT "TicketAssignment_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TicketAssignment" ADD CONSTRAINT "TicketAssignment_managerId_fkey" FOREIGN KEY ("managerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_assignedProviderId_fkey" FOREIGN KEY ("assignedProviderId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuoteInvite" ADD CONSTRAINT "QuoteInvite_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuoteInvite" ADD CONSTRAINT "QuoteInvite_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Quote" ADD CONSTRAINT "Quote_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Quote" ADD CONSTRAINT "Quote_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TicketMedia" ADD CONSTRAINT "TicketMedia_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TicketMedia" ADD CONSTRAINT "TicketMedia_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinancialDocument" ADD CONSTRAINT "FinancialDocument_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinancialDocument" ADD CONSTRAINT "FinancialDocument_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TicketLog" ADD CONSTRAINT "TicketLog_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TicketLog" ADD CONSTRAINT "TicketLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OwnerRepair" ADD CONSTRAINT "OwnerRepair_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InternalOrder" ADD CONSTRAINT "InternalOrder_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WarrantyClaim" ADD CONSTRAINT "WarrantyClaim_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WarrantyClaim" ADD CONSTRAINT "WarrantyClaim_quoteId_fkey" FOREIGN KEY ("quoteId") REFERENCES "Quote"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TechnicalReview" ADD CONSTRAINT "TechnicalReview_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Inspection" ADD CONSTRAINT "Inspection_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Inspection" ADD CONSTRAINT "Inspection_inspectorId_fkey" FOREIGN KEY ("inspectorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Inspection" ADD CONSTRAINT "Inspection_relatedId_fkey" FOREIGN KEY ("relatedId") REFERENCES "Inspection"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InspectionReport" ADD CONSTRAINT "InspectionReport_inspectionId_fkey" FOREIGN KEY ("inspectionId") REFERENCES "Inspection"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InspectionReport" ADD CONSTRAINT "InspectionReport_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InspectionPhoto" ADD CONSTRAINT "InspectionPhoto_inspectionId_fkey" FOREIGN KEY ("inspectionId") REFERENCES "Inspection"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InspectionPhoto" ADD CONSTRAINT "InspectionPhoto_uploaderId_fkey" FOREIGN KEY ("uploaderId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InspectionEvent" ADD CONSTRAINT "InspectionEvent_inspectionId_fkey" FOREIGN KEY ("inspectionId") REFERENCES "Inspection"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InspectionEvent" ADD CONSTRAINT "InspectionEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InspectionNotice" ADD CONSTRAINT "InspectionNotice_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "InspectionEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InspectionNotice" ADD CONSTRAINT "InspectionNotice_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InspectionNotice" ADD CONSTRAINT "InspectionNotice_sentById_fkey" FOREIGN KEY ("sentById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContractEvent" ADD CONSTRAINT "ContractEvent_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "ContractTask"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContractFile" ADD CONSTRAINT "ContractFile_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "ContractTask"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE FUNCTION imogestor_stage.sync_account_roles() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.role IS DISTINCT FROM OLD.role AND NEW.roles IS NOT DISTINCT FROM OLD.roles THEN
      NEW.roles := array_remove(NEW.roles, OLD.role);
    END IF;
  END IF;
  IF NOT (NEW.role = ANY(NEW.roles)) THEN
    NEW.roles := array_append(NEW.roles, NEW.role);
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER sync_account_roles BEFORE INSERT OR UPDATE OF role, roles
  ON imogestor_stage."User" FOR EACH ROW EXECUTE FUNCTION imogestor_stage.sync_account_roles();
ALTER TABLE "ContractTask"
 ADD FOREIGN KEY ("inspectionId") REFERENCES "Inspection"(id),
 ADD FOREIGN KEY ("requesterId") REFERENCES "User"(id),
 ADD FOREIGN KEY ("managerId") REFERENCES "User"(id),
 ADD CHECK ("draftDue" <= "reviewDue" AND "reviewDue" <= delivery AND "visitDue" <= delivery),
 ADD CHECK (("visitPlan"='linked') = ("inspectionId" IS NOT NULL)),
 ADD CHECK (stage <> 'done' OR (signed IS NOT NULL AND delivered IS NOT NULL AND delivered >= signed));
ALTER TABLE "ContractEvent" ADD FOREIGN KEY ("actorId") REFERENCES "User"(id);
ALTER TABLE "User" ALTER COLUMN roles SET NOT NULL, ADD CHECK ("sourcePersonId" IS NULL),
 ADD CHECK (username IS NOT NULL OR nullif(trim(email),'') IS NOT NULL OR phone ~ '^\+[1-9][0-9]{7,14}$' IS TRUE),
 ADD CHECK (username ~ '^[a-z][a-z0-9._-]{2,39}$');
ALTER TABLE "Ticket" ADD CHECK (("propertyId" IS NOT NULL) <> ("sourcePropertyId" IS NOT NULL)),
 ADD CHECK ("requesterId" IS NOT NULL OR "requesterName" IS NOT NULL);
ALTER TABLE "FinancialDocument" ADD CHECK (kind IN ('NOTA_FISCAL','RECIBO')),
 ADD CHECK (mime IN ('application/pdf','image/jpeg','image/png','image/webp')),
 ADD CHECK ("sizeBytes" BETWEEN 1 AND 4194304);
CREATE UNIQUE INDEX "Quote_single_approved_per_ticket" ON "Quote"("ticketId") WHERE status='APROVADO';
ALTER TABLE "PropertyEvent" ADD UNIQUE ("propertyId",id),
 ADD FOREIGN KEY ("propertyId","resolvesId") REFERENCES "PropertyEvent"("propertyId",id),
 ADD FOREIGN KEY ("inspectionId") REFERENCES "Inspection"(id),
 ADD FOREIGN KEY ("authorId") REFERENCES "User"(id),
 ADD FOREIGN KEY ("ticketId") REFERENCES "Ticket"(id),
 ADD CHECK (kind IN ('entrada','divergencia','manutencao','saida','preparo','solucao','revistoria','fotografica','conhecimento')),
 ADD CHECK ("occurredOn" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
 ADD CHECK ((kind='solucao')=("resolvesId" IS NOT NULL));
ALTER TABLE "Inspection" ADD CHECK (("scheduledStart" IS NULL AND "scheduledEnd" IS NULL) OR ("scheduledStart" IS NOT NULL AND "scheduledEnd" IS NOT NULL AND "scheduledEnd">"scheduledStart"));
ALTER TABLE "OwnerRepair" ADD CHECK (phase IN ('invited','review','revise','active','reported','done','released'));
ALTER TABLE "InternalOrder" ADD CHECK (jsonb_typeof(participants)='array');
ALTER TABLE "TechnicalReview" ADD CHECK (phase IN ('open','return','reported','resolved','declined'));
REVOKE ALL ON ALL TABLES IN SCHEMA imogestor_stage FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA imogestor_stage FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA imogestor_stage FROM PUBLIC, anon, authenticated, service_role;
DO $$
DECLARE t text;
BEGIN
 FOR t IN SELECT tablename FROM pg_tables WHERE schemaname='imogestor_stage' LOOP
  EXECUTE format('ALTER TABLE imogestor_stage.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY app_only ON imogestor_stage.%I FOR ALL TO novo_gestor_app USING (true) WITH CHECK (true)',t);
 END LOOP;
END $$;
GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA imogestor_stage TO novo_gestor_app;
REVOKE UPDATE ON "ContractEvent","ContractFile","WarrantyClaim","FinancialDocument","PropertyEvent","InternalOrder","MediaBlob" FROM novo_gestor_app;
GRANT DELETE ON "User","NoticeSettings","QuoteInvite","MediaBlob" TO novo_gestor_app;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA imogestor_stage TO novo_gestor_app;
COMMIT;
