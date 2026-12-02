import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations-postgresql",
  },
  datasource: {
    // Client generation does not need a live database URL. Database commands
    // still fail safely until DATABASE_URL or DIRECT_URL is configured.
    url: process.env.DIRECT_URL || process.env.DATABASE_URL || "",
  },
});
