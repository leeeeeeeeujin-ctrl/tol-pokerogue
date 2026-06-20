import pg from "pg";
import { loadLocalEnv, requiredEnv } from "./env.mjs";

loadLocalEnv();

const { Pool } = pg;

export const pool = new Pool({
  connectionString: requiredEnv("DATABASE_URL"),
  ssl: process.env.DATABASE_SSL === "0" ? false : { rejectUnauthorized: false },
});

export async function query(text, params = []) {
  return pool.query(text, params);
}

export async function withTransaction(callback) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await callback(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function initSchema() {
  await query(`
    create table if not exists accounts (
      id text primary key,
      username text not null unique,
      password_hash text not null,
      chat_nickname text,
      created_at timestamptz not null default now(),
      last_logged_in timestamptz,
      last_session_slot integer not null default -1,
      discord_id text not null default '',
      google_id text not null default ''
    );

    create table if not exists auth_sessions (
      token text primary key,
      account_id text not null references accounts(id) on delete cascade,
      created_at timestamptz not null default now(),
      last_seen timestamptz not null default now(),
      client_session_id text
    );

    create table if not exists system_saves (
      account_id text primary key references accounts(id) on delete cascade,
      data text not null,
      trainer_id integer,
      secret_id integer,
      updated_at timestamptz not null default now()
    );

    create table if not exists session_saves (
      account_id text not null references accounts(id) on delete cascade,
      slot integer not null,
      data text not null,
      trainer_id integer,
      secret_id integer,
      is_cleared boolean not null default false,
      is_victory boolean not null default false,
      updated_at timestamptz not null default now(),
      primary key (account_id, slot)
    );

    create table if not exists chat_messages (
      id bigserial primary key,
      account_id text not null references accounts(id) on delete cascade,
      nickname text not null,
      body text not null,
      created_at timestamptz not null default now()
    );

    alter table accounts add column if not exists chat_nickname text;

    create index if not exists idx_auth_sessions_account_id on auth_sessions(account_id);
    create index if not exists idx_session_saves_account_slot on session_saves(account_id, slot);
    create index if not exists idx_chat_messages_created_at on chat_messages(created_at desc);
  `);
}
