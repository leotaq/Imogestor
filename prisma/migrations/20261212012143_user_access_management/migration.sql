ALTER TABLE novo_gestor."User"
  ADD COLUMN "sessionVersion" INTEGER NOT NULL DEFAULT 0;

GRANT DELETE ON TABLE novo_gestor."User" TO novo_gestor_app;
