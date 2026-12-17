import test from "node:test";
import assert from "node:assert/strict";
import { databaseSettings } from "../src/lib/database-settings";

test("a aplicação usa o pool por transação sem mudar migrações ou conexões diretas", () => {
  const runtime = process.env.NOVABASE_DATABASE_URL;
  const migration = process.env.NOVABASE_MIGRATION_URL;
  try {
    const uri = "postgresql://local.pooler.supabase.com:5432/postgres?sslmode=verify-full";
    process.env.NOVABASE_DATABASE_URL = uri;
    process.env.NOVABASE_MIGRATION_URL = uri;
    const settings = databaseSettings();
    const url = new URL(settings.runtimeUrl!);
    assert.equal(url.port, "6543");
    assert.equal(url.searchParams.get("sslmode"), "verify-full");
    assert.equal(url.searchParams.get("schema"), "novo_gestor");
    assert.equal(new URL(settings.migrationUrl!).port, "5432");
    process.env.NOVABASE_DATABASE_URL = "postgresql://localhost:5432/postgres";
    assert.equal(new URL(databaseSettings().runtimeUrl!).port, "5432");
  } finally {
    if (runtime === undefined) delete process.env.NOVABASE_DATABASE_URL;
    else process.env.NOVABASE_DATABASE_URL = runtime;
    if (migration === undefined) delete process.env.NOVABASE_MIGRATION_URL;
    else process.env.NOVABASE_MIGRATION_URL = migration;
  }
});
