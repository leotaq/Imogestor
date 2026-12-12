SET LOCAL lock_timeout = '750ms';
CREATE TABLE novo_gestor."FinancialDocument" (
  id UUID PRIMARY KEY,
  "ticketId" TEXT NOT NULL REFERENCES novo_gestor."Ticket"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  "providerId" TEXT NOT NULL REFERENCES novo_gestor."User"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  kind novo_gestor."PaymentDocument" NOT NULL CHECK (kind IN ('NOTA_FISCAL','RECIBO')),
  mime TEXT NOT NULL CHECK (mime IN ('application/pdf','image/jpeg','image/png','image/webp')),
  "sizeBytes" INTEGER NOT NULL CHECK ("sizeBytes" BETWEEN 1 AND 4194304),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX "FinancialDocument_ticketId_createdAt_idx" ON novo_gestor."FinancialDocument" ("ticketId","createdAt");
CREATE INDEX "FinancialDocument_providerId_idx" ON novo_gestor."FinancialDocument" ("providerId");
ALTER TABLE novo_gestor."FinancialDocument" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON novo_gestor."FinancialDocument" FROM PUBLIC, anon, authenticated, service_role, novo_gestor_app;
GRANT SELECT, INSERT ON novo_gestor."FinancialDocument" TO novo_gestor_app;
CREATE POLICY read_documents ON novo_gestor."FinancialDocument" FOR SELECT TO novo_gestor_app USING (true);
CREATE POLICY append_documents ON novo_gestor."FinancialDocument" FOR INSERT TO novo_gestor_app WITH CHECK (true);
