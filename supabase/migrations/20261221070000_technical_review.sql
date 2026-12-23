BEGIN;
CREATE TABLE novo_gestor."TechnicalReview" (
 "ticketId" text PRIMARY KEY REFERENCES novo_gestor."Ticket"(id) ON DELETE CASCADE,
 phase text NOT NULL CHECK (phase IN ('open','return','reported','resolved','declined')),
 reason text NOT NULL,
 outcome text,
 revision uuid NOT NULL,
 "openedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" timestamp(3) NOT NULL
);
CREATE INDEX "TechnicalReview_phase_idx" ON novo_gestor."TechnicalReview"(phase);
ALTER TABLE novo_gestor."TechnicalReview" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON novo_gestor."TechnicalReview" FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON novo_gestor."TechnicalReview" TO novo_gestor_app;
CREATE POLICY review_access ON novo_gestor."TechnicalReview" FOR ALL TO novo_gestor_app USING (true) WITH CHECK (true);
COMMIT;
