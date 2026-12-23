BEGIN;
ALTER TYPE novo_gestor."Role" ADD VALUE 'GESTOR_PATRIMONIAL' AFTER 'GESTOR';

CREATE TABLE novo_gestor."TicketAssignment" (
  "ticketId" text PRIMARY KEY REFERENCES novo_gestor."Ticket"(id) ON DELETE CASCADE ON UPDATE CASCADE,
  "managerId" text NOT NULL REFERENCES novo_gestor."User"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  revision uuid NOT NULL,
  unread boolean NOT NULL DEFAULT false
);
CREATE INDEX "TicketAssignment_managerId_unread_idx" ON novo_gestor."TicketAssignment" ("managerId", unread);
ALTER TABLE novo_gestor."TicketAssignment" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON novo_gestor."TicketAssignment" FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON novo_gestor."TicketAssignment" TO novo_gestor_app;
CREATE POLICY assignment_app ON novo_gestor."TicketAssignment"
  FOR ALL TO novo_gestor_app USING (true) WITH CHECK (true);
COMMIT;
