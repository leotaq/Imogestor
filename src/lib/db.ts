import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { databaseSettings } from "./database-settings";

export function createDatabaseClient() {
  const { runtimeUrl: connectionString, schema } = databaseSettings();
  if (!connectionString) {
    throw new Error("Configure NOVABASE_DATABASE_URL para conectar ao Supabase.");
  }

  return new PrismaClient({
    adapter: new PrismaPg({ connectionString, max: 2, idleTimeoutMillis: 3_000, connectionTimeoutMillis: 8_000 }, { schema }),
  });
}

const globalDatabase = globalThis as typeof globalThis & { prisma?: PrismaClient };

export function getDatabase() {
  globalDatabase.prisma ??= createDatabaseClient();
  return globalDatabase.prisma;
}
