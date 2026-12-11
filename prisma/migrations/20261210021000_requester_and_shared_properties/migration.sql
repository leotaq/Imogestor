BEGIN;
SET LOCAL search_path TO novo_gestor;

CREATE TYPE "novo_gestor"."RequesterType" AS ENUM (
  'PROPRIETARIO',
  'INQUILINO'
);

ALTER TABLE "novo_gestor"."Ticket"
  ADD COLUMN "requesterType" "novo_gestor"."RequesterType";

GRANT SELECT (
  id, code, code_normalized, address, property_street, property_number,
  property_complement, property_neighborhood, property_city
) ON TABLE public.properties TO novo_gestor_app;

GRANT INSERT (
  code, code_normalized, address, property_street, property_number,
  property_complement, property_neighborhood, property_city
) ON TABLE public.properties TO novo_gestor_app;

GRANT UPDATE (
  code, code_normalized, address, property_street, property_number,
  property_complement, property_neighborhood, property_city
) ON TABLE public.properties TO novo_gestor_app;

COMMIT;
