BEGIN;
CREATE TABLE novo_gestor."WarrantyClaim" (
  "ticketId" text PRIMARY KEY REFERENCES novo_gestor."Ticket"(id) ON DELETE CASCADE,
  "quoteId" text NOT NULL REFERENCES novo_gestor."Quote"(id) ON DELETE RESTRICT,
  "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "WarrantyClaim_quoteId_idx" ON novo_gestor."WarrantyClaim" ("quoteId");
ALTER TABLE novo_gestor."WarrantyClaim" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON novo_gestor."WarrantyClaim" FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON novo_gestor."WarrantyClaim" TO novo_gestor_app;
CREATE POLICY warranty_access ON novo_gestor."WarrantyClaim" FOR ALL TO novo_gestor_app USING (true) WITH CHECK (true);
COMMIT;
