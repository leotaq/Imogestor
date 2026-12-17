export function databaseSettings() {
  const runtimeUrl = process.env.NOVABASE_DATABASE_URL;
  const schema = "novo_gestor";
  function urlForSchema(value?: string, runtime = false) {
    if (!value) return undefined;
    const url = new URL(value);
    // A aplicação compartilha conexões por transação. Migrações mantêm a sessão.
    if (runtime && url.hostname.endsWith(".pooler.supabase.com") && url.port === "5432") {
      url.port = "6543";
    }
    url.searchParams.set("schema", schema);
    return url.href;
  }

  return {
    schema,
    runtimeUrl: urlForSchema(runtimeUrl, true),
    migrationUrl: urlForSchema(process.env.NOVABASE_MIGRATION_URL),
  } as const;
}
