BEGIN;
CREATE TABLE novo_gestor."InternalOrder" (
  "ticketId" text PRIMARY KEY REFERENCES novo_gestor."Ticket"(id) ON DELETE CASCADE,
  participants jsonb NOT NULL CHECK (jsonb_typeof(participants) = 'array'),
  revision text NOT NULL
);
ALTER TABLE novo_gestor."InternalOrder" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON novo_gestor."InternalOrder" FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON novo_gestor."InternalOrder" TO novo_gestor_app;
CREATE POLICY internal_order_access ON novo_gestor."InternalOrder" FOR ALL TO novo_gestor_app USING (true) WITH CHECK (true);
COMMIT;
