-- novabase: o Visto New usa service_role no servidor e o Novo Gestor usa privilégios por coluna.
SET LOCAL lock_timeout = '500ms';
SET LOCAL statement_timeout = '5s';

ALTER TABLE public.__codex_probe ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.default_checklist_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inspection_checklist_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inspection_status_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inspections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.people ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.properties ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE
  public.__codex_probe,
  public.default_checklist_items,
  public.inspection_checklist_items,
  public.inspection_status_events,
  public.inspections,
  public.people,
  public.properties
FROM anon, authenticated;

-- O perfil privado atende toda a imobiliária. Seus privilégios de coluna continuam obrigatórios.
CREATE POLICY novo_gestor_read_people ON public.people
  FOR SELECT TO novo_gestor_app USING (true);
CREATE POLICY novo_gestor_read_properties ON public.properties
  FOR SELECT TO novo_gestor_app USING (true);
CREATE POLICY novo_gestor_insert_properties ON public.properties
  FOR INSERT TO novo_gestor_app WITH CHECK (true);
CREATE POLICY novo_gestor_update_properties ON public.properties
  FOR UPDATE TO novo_gestor_app USING (true) WITH CHECK (true);

-- As outras cinco tabelas permanecem fechadas para perfis sujeitos a RLS.
