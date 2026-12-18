ALTER TABLE novo_gestor."Ticket" ADD COLUMN "trackingKey" text;
CREATE INDEX "Ticket_trackingKey_idx" ON novo_gestor."Ticket" ("trackingKey");
