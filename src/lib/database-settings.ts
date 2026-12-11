export function databaseSettings() {
  const runtimeUrl = process.env.NOVABASE_DATABASE_URL;
  const schema = "novo_gestor";
  function urlForSchema(value?: string) {
    if (!value) return undefined;
    const url = new URL(value);
    url.searchParams.set("schema", schema);
    return url.href;
  }

  return {
    schema,
    runtimeUrl: urlForSchema(runtimeUrl),
    migrationUrl: urlForSchema(process.env.NOVABASE_MIGRATION_URL),
  } as const;
}
