BEGIN;
CREATE TABLE novo_gestor."NoticeFlag" (
  key text NOT NULL, scope text NOT NULL,
  priority boolean NOT NULL DEFAULT false, read boolean NOT NULL DEFAULT false,
  done boolean NOT NULL DEFAULT false, dismissed boolean NOT NULL DEFAULT false, "actorId" text NOT NULL,
  "updatedAt" timestamp(3) NOT NULL,
  PRIMARY KEY (scope, key)
);
CREATE TABLE novo_gestor."NoticeSettings" (scope text PRIMARY KEY, config jsonb NOT NULL);
ALTER TABLE novo_gestor."NoticeFlag" ENABLE ROW LEVEL SECURITY;
ALTER TABLE novo_gestor."NoticeSettings" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON novo_gestor."NoticeFlag", novo_gestor."NoticeSettings" FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON novo_gestor."NoticeFlag", novo_gestor."NoticeSettings" TO novo_gestor_app;
CREATE POLICY notice_flag_app ON novo_gestor."NoticeFlag" FOR ALL TO novo_gestor_app USING (true) WITH CHECK (true);
CREATE POLICY notice_settings_app ON novo_gestor."NoticeSettings" FOR ALL TO novo_gestor_app USING (true) WITH CHECK (true);
COMMIT;
