-- Run as owner after prepare.sql, backup verification and staging checks.
-- Provide the administrator login via a transaction-local setting.
BEGIN;
SET LOCAL lock_timeout='5s';
LOCK TABLE novo_gestor."User", novo_gestor."Ticket" IN SHARE MODE;
DO $$
DECLARE selected_login text := current_setting('imogestor.owner_login');
BEGIN
 IF (SELECT count(*) FROM imogestor_stage."User")<>0 THEN RAISE EXCEPTION 'Not a fresh installation'; END IF;
 INSERT INTO imogestor_stage."User"(id,name,username,email,phone,"passwordHash","sessionVersion",role,roles,active)
 SELECT gen_random_uuid()::text,coalesce(p.name,u.name),u.username,u.email,u.phone,u."passwordHash",u."sessionVersion"+1,'ADMIN',ARRAY['ADMIN']::imogestor_stage."Role"[],true
 FROM novo_gestor."User" u LEFT JOIN public.people p ON p.id=u."sourcePersonId"
 WHERE u.username=selected_login AND u.active AND u.role='ADMIN' AND (u."sourcePersonId" IS NULL OR p.active) AND length(u."passwordHash")>20;
 IF (SELECT count(*) FROM imogestor_stage."User")<>1 THEN RAISE EXCEPTION 'Administrator missing'; END IF;
END $$;
ALTER SCHEMA novo_gestor RENAME TO imogestor_legacy_20261223;
REVOKE ALL ON SCHEMA imogestor_legacy_20261223 FROM PUBLIC,anon,authenticated,service_role,novo_gestor_app,imogestor_mac;
ALTER SCHEMA imogestor_stage RENAME TO novo_gestor;
GRANT USAGE ON SCHEMA novo_gestor TO novo_gestor_app;
DO $$
BEGIN
 IF has_schema_privilege('novo_gestor_app','imogestor_legacy_20261223','usage')
 OR has_schema_privilege('imogestor_mac','imogestor_legacy_20261223','usage') THEN RAISE EXCEPTION 'Legacy permissions'; END IF;
END $$;
COMMIT;
