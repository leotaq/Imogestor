import "dotenv/config";
import { defineConfig } from "prisma/config";
import { databaseSettings } from "./src/lib/database-settings";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: databaseSettings().migrationUrl,
  },
});
