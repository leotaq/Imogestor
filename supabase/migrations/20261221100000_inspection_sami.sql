BEGIN;
ALTER TYPE novo_gestor."InspectionStatus" RENAME TO "InspectionStatusLegacy";
CREATE TYPE novo_gestor."InspectionStatus" AS ENUM ('SOLICITADA','AGENDADA','REAGENDAR','REALIZADA','FINALIZADA','CANCELADA');
ALTER TABLE novo_gestor."Inspection" ALTER COLUMN status DROP DEFAULT,
 ADD COLUMN "keyPickup" text NOT NULL DEFAULT '',
 ADD COLUMN "accessContact" text NOT NULL DEFAULT '',
 ADD COLUMN "priority" boolean NOT NULL DEFAULT false,
 ADD COLUMN "performedAt" timestamp(3);
DO $$
DECLARE c text;
BEGIN
 FOR c IN SELECT conname FROM pg_constraint WHERE conrelid='novo_gestor."Inspection"'::regclass AND contype='c' AND pg_get_constraintdef(oid) LIKE '%requiresPhotos%' LOOP
 EXECUTE format('ALTER TABLE novo_gestor."Inspection" DROP CONSTRAINT %I',c);
 END LOOP;
END $$;
UPDATE novo_gestor."InspectionNotice" n SET "supersededAt"=now()
 FROM novo_gestor."InspectionEvent" e WHERE n."eventId"=e.id AND n."supersededAt" IS NULL AND e.action IN ('Relatório entregue','Relatório aprovado','Relatório devolvido para correção','Vistoria iniciada');
UPDATE novo_gestor."Inspection" SET "performedAt"=COALESCE("scheduledStart","updatedAt") WHERE status IN ('EM_REVISAO','FINALIZADA');
ALTER TABLE novo_gestor."Inspection" ALTER COLUMN status TYPE novo_gestor."InspectionStatus"
 USING (CASE status::text WHEN 'EM_REVISAO' THEN 'REALIZADA' WHEN 'EM_EXECUCAO' THEN 'AGENDADA' WHEN 'CORRECAO' THEN 'REAGENDAR' ELSE status::text END)::novo_gestor."InspectionStatus";
ALTER TABLE novo_gestor."Inspection" ALTER COLUMN status SET DEFAULT 'SOLICITADA';
UPDATE novo_gestor."Inspection" SET "scheduledStart"=NULL,"scheduledEnd"=NULL WHERE status='REAGENDAR';
DROP TYPE novo_gestor."InspectionStatusLegacy";
COMMIT;
