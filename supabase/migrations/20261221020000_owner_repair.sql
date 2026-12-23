BEGIN;
CREATE TABLE novo_gestor."OwnerRepair" (
  "ticketId" text PRIMARY KEY REFERENCES novo_gestor."Ticket"(id) ON DELETE CASCADE,
  phase text NOT NULL CHECK (phase IN ('invited','review','revise','active','reported','done','released')),
  revision text NOT NULL,
  "linkHash" text UNIQUE, expires timestamp(3),
  owner text, phone text, executor text, access text,
  proposed timestamp(3), deadline timestamp(3),
  requirements text[] NOT NULL DEFAULT '{}',
  "updatedAt" timestamp(3) NOT NULL
);
ALTER TABLE novo_gestor."OwnerRepair" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON novo_gestor."OwnerRepair" FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON novo_gestor."OwnerRepair" TO novo_gestor_app;
CREATE POLICY owner_repair_app ON novo_gestor."OwnerRepair" FOR ALL TO novo_gestor_app USING (true) WITH CHECK (true);
COMMIT;
