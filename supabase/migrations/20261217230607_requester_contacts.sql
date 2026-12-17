SET LOCAL lock_timeout = '1s';
CREATE TABLE novo_gestor."Contact" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  "nameKey" TEXT NOT NULL,
  phone TEXT NOT NULL,
  kind novo_gestor."RequesterType" NOT NULL,
  version INTEGER NOT NULL DEFAULT 0,
  UNIQUE (kind, phone, "nameKey")
);
ALTER TABLE novo_gestor."Contact" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON novo_gestor."Contact" FROM PUBLIC, anon, authenticated, service_role, novo_gestor_app;
GRANT SELECT, INSERT, UPDATE ON novo_gestor."Contact" TO novo_gestor_app;
CREATE POLICY read_contacts ON novo_gestor."Contact" FOR SELECT TO novo_gestor_app USING (true);
CREATE POLICY add_contacts ON novo_gestor."Contact" FOR INSERT TO novo_gestor_app WITH CHECK (true);
CREATE POLICY edit_contacts ON novo_gestor."Contact" FOR UPDATE TO novo_gestor_app USING (true) WITH CHECK (true);
ALTER TABLE novo_gestor."Ticket" ADD COLUMN "contactId" UUID REFERENCES novo_gestor."Contact"(id) ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "Ticket_contactId_idx" ON novo_gestor."Ticket" ("contactId");
GRANT SELECT ("contactId"), INSERT ("contactId"), UPDATE ("contactId") ON novo_gestor."Ticket" TO novo_gestor_app;
