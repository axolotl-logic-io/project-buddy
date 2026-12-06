import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

// One row per account. The email is stored normalized (trimmed and
// lower-cased; see src/accounts/users-store.ts), so each address has one
// account however it was typed. A session carries the epoch it was signed
// in at, and only sessions at the current epoch are signed in, so raising
// it signs the user out everywhere.
// The name is what rite replies call the user, stored
// trimmed (src/accounts/user-name.ts); null when they have none.
// account_state is "invited" for an account a quest invitation created,
// until its user completes sign-up, and "signed_up" otherwise. It says
// nothing about which quest invitations the user has accepted
// (quest_invitations, quest_members).
// time_zone is the IANA time zone the user chose at sign-up or in Settings.
// Their quests' days start at midnight there (src/lists/quest-today.ts).
// It is UTC until they choose one.
// rites_enabled is whether the user turned on Rites in Settings, which
// shows them the Grimoire and lets them perform rites. It is off until they
// turn it on.
// health_since is when the user's health started, full: when the account
// was made, or when health began for an account made before it
// (src/health/health.ts).
export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull().unique(),
    sessionEpoch: integer("session_epoch").notNull().default(0),
    name: text("name"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    role: text("role").notNull().default("user"),
    accountState: text("account_state").notNull().default("signed_up"),
    timeZone: text("time_zone").notNull().default("UTC"),
    ritesEnabled: boolean("rites_enabled").notNull().default(false),
    healthSince: timestamp("health_since", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check("users_role_valid", sql`${table.role} in ('user', 'admin')`),
    check(
      "users_account_state_valid",
      sql`${table.accountState} in ('invited', 'signed_up')`,
    ),
    check(
      "users_email_normalized",
      sql`${table.email} = lower(btrim(${table.email})) and ${table.email} <> ''`,
    ),
    check(
      "users_name_normalized",
      sql`${table.name} is null or (${table.name} = btrim(${table.name}) and ${table.name} <> '' and char_length(${table.name}) <= 60 and ${table.name} !~ '[{}\\r\\n]')`,
    ),
  ],
);

// Emailed sign-in links, stored as the SHA-256 of each link's token, so the
// table alone signs no one in. A link works until it expires and is
// deleted with its user.
export const signInLinks = pgTable(
  "login_links",
  {
    tokenHash: text("token_hash").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("login_links_user_id_idx").on(table.userId)],
);
