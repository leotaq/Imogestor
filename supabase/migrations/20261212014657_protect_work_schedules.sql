-- O servidor do Visto New usa service_role para ler, salvar e remover horários.
SET LOCAL lock_timeout = '500ms';
SET LOCAL statement_timeout = '5s';

ALTER POLICY "service role full access" ON public.work_schedules TO service_role;
REVOKE ALL PRIVILEGES ON TABLE public.work_schedules FROM anon, authenticated;
