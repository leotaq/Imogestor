BEGIN;
CREATE TYPE novo_gestor."InspectionType" AS ENUM ('OCUPACAO','DESOCUPACAO','REVISTORIA','FOTOGRAFICA','CONHECIMENTO');
CREATE TYPE novo_gestor."InspectionStatus" AS ENUM ('SOLICITADA','AGENDADA','EM_EXECUCAO','EM_REVISAO','CORRECAO','FINALIZADA','CANCELADA');
CREATE TABLE novo_gestor."InspectionSequence" ("year" integer PRIMARY KEY, "value" integer NOT NULL);
CREATE TABLE novo_gestor."Inspection" (
 id uuid PRIMARY KEY, protocol text NOT NULL UNIQUE, "propertyId" uuid NOT NULL,
 type novo_gestor."InspectionType" NOT NULL, status novo_gestor."InspectionStatus" NOT NULL DEFAULT 'SOLICITADA',
 "requesterId" text NOT NULL REFERENCES novo_gestor."User"(id) ON DELETE RESTRICT,
 "requesterRole" novo_gestor."Role" NOT NULL, "inspectorId" text REFERENCES novo_gestor."User"(id) ON DELETE RESTRICT,
 "relatedId" uuid REFERENCES novo_gestor."Inspection"(id) ON DELETE RESTRICT,
 reference text NOT NULL DEFAULT '', instructions text NOT NULL DEFAULT '', "accessNotes" text NOT NULL DEFAULT '',
 "desiredBy" timestamp(3), "requiresPhotos" boolean NOT NULL DEFAULT false,
 "scheduledStart" timestamp(3), "scheduledEnd" timestamp(3), revision integer NOT NULL DEFAULT 0,
 "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" timestamp(3) NOT NULL,
 CHECK (("scheduledStart" IS NULL AND "scheduledEnd" IS NULL) OR ("scheduledStart" IS NOT NULL AND "scheduledEnd" > "scheduledStart")),
 CHECK (type <> 'FOTOGRAFICA' OR "requiresPhotos")
);
CREATE INDEX ON novo_gestor."Inspection" ("propertyId","createdAt");
CREATE INDEX ON novo_gestor."Inspection" ("inspectorId",status,"scheduledStart");
CREATE INDEX ON novo_gestor."Inspection" (status,"scheduledStart");
CREATE TABLE novo_gestor."InspectionReport" (
 id uuid PRIMARY KEY, "inspectionId" uuid NOT NULL REFERENCES novo_gestor."Inspection"(id) ON DELETE RESTRICT,
 version integer NOT NULL, "authorId" text NOT NULL REFERENCES novo_gestor."User"(id) ON DELETE RESTRICT,
 summary text NOT NULL, rooms jsonb NOT NULL, "photoKeys" text[] NOT NULL DEFAULT '{}',
 "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE ("inspectionId",version)
);
CREATE TABLE novo_gestor."InspectionPhoto" (
 key text PRIMARY KEY, "inspectionId" uuid NOT NULL REFERENCES novo_gestor."Inspection"(id) ON DELETE RESTRICT,
 "uploaderId" text NOT NULL REFERENCES novo_gestor."User"(id) ON DELETE RESTRICT,
 "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX ON novo_gestor."InspectionPhoto" ("inspectionId");
CREATE TABLE novo_gestor."InspectionEvent" (
 id uuid PRIMARY KEY, "inspectionId" uuid NOT NULL REFERENCES novo_gestor."Inspection"(id) ON DELETE RESTRICT,
 "actorId" text NOT NULL REFERENCES novo_gestor."User"(id) ON DELETE RESTRICT,
 "actorRole" novo_gestor."Role" NOT NULL, action text NOT NULL, note text NOT NULL,
 "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX ON novo_gestor."InspectionEvent" ("inspectionId","createdAt");
CREATE TABLE novo_gestor."InspectionNotice" (
 id uuid PRIMARY KEY, "eventId" uuid NOT NULL REFERENCES novo_gestor."InspectionEvent"(id) ON DELETE RESTRICT,
 "recipientId" text NOT NULL REFERENCES novo_gestor."User"(id) ON DELETE RESTRICT,
 "recipientRole" novo_gestor."Role" NOT NULL, message text NOT NULL,
 "readAt" timestamp(3), "sentAt" timestamp(3), "sentById" text REFERENCES novo_gestor."User"(id) ON DELETE RESTRICT,
 "supersededAt" timestamp(3), "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE ("eventId","recipientId","recipientRole")
);
CREATE INDEX ON novo_gestor."InspectionNotice" ("recipientId","recipientRole","readAt");
ALTER TABLE novo_gestor."PropertyEvent" ADD COLUMN "inspectionId" uuid UNIQUE REFERENCES novo_gestor."Inspection"(id) ON DELETE RESTRICT;
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['InspectionSequence','Inspection','InspectionReport','InspectionPhoto','InspectionEvent','InspectionNotice'] LOOP
  EXECUTE format('ALTER TABLE novo_gestor.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON novo_gestor.%I FROM PUBLIC, anon, authenticated',t);
  EXECUTE format('GRANT SELECT, INSERT, UPDATE ON novo_gestor.%I TO novo_gestor_app',t);
  EXECUTE format('CREATE POLICY inspection_access ON novo_gestor.%I FOR ALL TO novo_gestor_app USING (true) WITH CHECK (true)',t);
 END LOOP;
END $$;
COMMIT;
