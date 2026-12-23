BEGIN;
ALTER TABLE novo_gestor."PropertyEvent" DROP CONSTRAINT "PropertyEvent_kind_check",
 ADD CONSTRAINT "PropertyEvent_kind_check" CHECK (kind IN ('entrada','divergencia','manutencao','saida','preparo','solucao','revistoria','fotografica','conhecimento'));
COMMIT;
