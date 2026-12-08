import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "sqlite",
  schema: "./src/db/schema.ts",
  dbCredentials: { url: "./data/claimrunner.db" },
  tablesFilter: ["!user", "!session", "!account", "!verification"],
});
