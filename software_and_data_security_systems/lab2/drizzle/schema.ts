import { sql } from "drizzle-orm";
import * as o from "drizzle-orm/sqlite-core";

export const Users = o.sqliteTable("users", {
  id: o
    .integer("id")
    .primaryKey()
    .references(() => UserAuth.userId),
});

export const UserAuth = o.sqliteTable("user_auth", {
  userId: o.integer("user_id").primaryKey({ autoIncrement: true }),
  otp: o.text("otp"),
  otpExpiresAt: o.text("otp_expires_at"),
  phoneNumber: o.text("phone_number").notNull().unique(),
  createdAt: o
    .text("created_at")
    .notNull()
    .default(sql`(CURRENT_TIMESTAMP)`),
  password: o.text("password"),
  twoFactorEnabled: o.integer("two_factor_enabled").notNull().default(0),
  twoFactorSecret: o.text("two_factor_secret"),
  pin: o.text("pin"),
});
