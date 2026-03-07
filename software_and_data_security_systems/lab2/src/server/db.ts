import { UserAuth, Users } from "@root/drizzle/schema";
import { Config } from "@root/src/server/config";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import path from "node:path";

export const Schema = {
  Users,
  UserAuth,
};

export const createConnection = (config: Config) => {
  const sqlite = new Database("./drizzle/db.sqlite");
  const db = drizzle(sqlite);
  const migrationsFolder = path.resolve(config.RootDir, "drizzle/migrations");
  migrate(db, { migrationsFolder });
  return db;
};
