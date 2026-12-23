BEGIN;
ALTER TYPE novo_gestor."Role" ADD VALUE 'VISTORIADOR' AFTER 'GESTOR_PATRIMONIAL';
ALTER TABLE novo_gestor."User" ADD COLUMN roles novo_gestor."Role"[] NOT NULL DEFAULT '{}';
UPDATE novo_gestor."User" SET roles = ARRAY[role];
ALTER TABLE novo_gestor."TicketLog" ADD COLUMN "actorRole" novo_gestor."Role";
ALTER TABLE novo_gestor."PropertyEvent" ADD COLUMN "authorRole" novo_gestor."Role";
CREATE FUNCTION novo_gestor.sync_account_roles() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.role IS DISTINCT FROM OLD.role AND NEW.roles IS NOT DISTINCT FROM OLD.roles THEN
      NEW.roles := array_remove(NEW.roles, OLD.role);
    END IF;
  END IF;
  IF NOT (NEW.role = ANY(NEW.roles)) THEN
    NEW.roles := array_append(NEW.roles, NEW.role);
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER sync_account_roles BEFORE INSERT OR UPDATE OF role, roles
  ON novo_gestor."User" FOR EACH ROW EXECUTE FUNCTION novo_gestor.sync_account_roles();
COMMIT;
