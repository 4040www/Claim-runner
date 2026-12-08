import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import path from "node:path";
import * as schema from "./schema";

const DB_PATH = process.env.DATABASE_PATH ?? path.join(process.cwd(), "data", "claimrunner.db");

const g = globalThis as unknown as { __crSqlite?: Database.Database };
export const sqlite = g.__crSqlite ?? new Database(DB_PATH);
sqlite.pragma("journal_mode = WAL");
sqlite.pragma("foreign_keys = ON");
if (process.env.NODE_ENV !== "production") g.__crSqlite = sqlite;

export const db = drizzle(sqlite, { schema });
export { schema };
