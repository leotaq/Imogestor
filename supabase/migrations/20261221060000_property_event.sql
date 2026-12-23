BEGIN;
CREATE TABLE novo_gestor."PropertyEvent" (
  id uuid PRIMARY KEY,
  "propertyId" uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('entrada','divergencia','manutencao','saida','preparo','solucao')),
  "occurredOn" text NOT NULL CHECK ("occurredOn" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  room text NOT NULL,
  description text NOT NULL,
  "ticketId" text REFERENCES novo_gestor."Ticket"(id) ON DELETE RESTRICT,
  "resolvesId" uuid UNIQUE,
  "authorId" text NOT NULL REFERENCES novo_gestor."User"(id),
  "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("propertyId",id),
  FOREIGN KEY ("propertyId","resolvesId") REFERENCES novo_gestor."PropertyEvent"("propertyId",id),
  CHECK ((kind='solucao') = ("resolvesId" IS NOT NULL))
);
CREATE INDEX "PropertyEvent_propertyId_occurredOn_createdAt_idx" ON novo_gestor."PropertyEvent" ("propertyId","occurredOn","createdAt");
ALTER TABLE novo_gestor."PropertyEvent" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON novo_gestor."PropertyEvent" FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON novo_gestor."PropertyEvent" TO novo_gestor_app;
CREATE POLICY property_event_access ON novo_gestor."PropertyEvent" FOR ALL TO novo_gestor_app USING (true) WITH CHECK (true);
COMMIT;
