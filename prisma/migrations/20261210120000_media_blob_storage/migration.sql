CREATE TABLE "MediaBlob" (
    "key" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MediaBlob_pkey" PRIMARY KEY ("key")
);

GRANT SELECT, INSERT, DELETE ON TABLE "MediaBlob" TO novo_gestor_app;
