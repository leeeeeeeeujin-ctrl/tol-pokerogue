import crypto from "node:crypto";
import http from "node:http";
import { pathToFileURL } from "node:url";
import { hashPassword, newToken, verifyPassword } from "./auth.mjs";
import { initSchema, pool, query, withTransaction } from "./db.mjs";

const port = Number(process.env.SERVER_PORT ?? 8001);
const gameUrl = process.env.GAME_URL ?? "http://localhost:8000";
const allowAllOrigins = process.env.CORS_ALLOW_ALL === "1";
const chatRetainMessages = Math.max(Number(process.env.CHAT_RETAIN_MESSAGES ?? 300), 50);

function send(res, status, body = "", headers = {}) {
  const payload = typeof body === "string" ? body : JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": typeof body === "string" ? "text/plain; charset=utf-8" : "application/json; charset=utf-8",
    ...headers,
  });
  res.end(payload);
}

function sendJson(res, status, body) {
  send(res, status, body, { "Content-Type": "application/json; charset=utf-8" });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.setEncoding("utf8");
    req.on("data", chunk => {
      body += chunk;
      if (body.length > 25_000_000) {
        req.destroy(new Error("Request body too large"));
      }
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

async function readRequestData(req) {
  const body = await readBody(req);
  const contentType = req.headers["content-type"] ?? "";
  if (contentType.includes("application/x-www-form-urlencoded")) {
    return Object.fromEntries(new URLSearchParams(body));
  }
  if (contentType.includes("application/json") && body) {
    return JSON.parse(body);
  }
  return body;
}

function applyCors(req, res) {
  const origin = req.headers.origin;
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "OPTIONS, GET, POST");
  res.setHeader("Access-Control-Allow-Origin", allowAllOrigins ? "*" : origin === gameUrl ? gameUrl : gameUrl);
}

async function getUser(req) {
  const token = req.headers.authorization;
  if (!token) {
    return null;
  }

  const result = await query(
    `
      select a.*
      from auth_sessions s
      join accounts a on a.id = s.account_id
      where s.token = $1
    `,
    [token],
  );

  if (result.rowCount === 0) {
    return null;
  }

  await query("update auth_sessions set last_seen = now() where token = $1", [token]);
  return result.rows[0];
}

async function requireUser(req, res) {
  const user = await getUser(req);
  if (!user) {
    send(res, 401, "unauthorized");
    return null;
  }
  return user;
}

async function getLastSessionSlot(accountId, fallback = -1) {
  const result = await query(
    "select slot from session_saves where account_id = $1 and is_cleared = false order by updated_at desc limit 1",
    [accountId],
  );
  return result.rowCount > 0 ? result.rows[0].slot : fallback;
}

async function updateLastSessionSlot(accountId) {
  const slot = await getLastSessionSlot(accountId, -1);
  await query("update accounts set last_session_slot = $2 where id = $1", [accountId, slot]);
  return slot;
}

function normalizeUsername(username) {
  return String(username ?? "").trim();
}

function trimCodePoints(value, maxLength) {
  return Array.from(value).slice(0, maxLength).join("");
}

function normalizeChatText(value, maxLength) {
  const visibleText = Array.from(String(value ?? ""), char => {
    const code = char.codePointAt(0) ?? 0;
    return code < 32 || code === 127 ? " " : char;
  }).join("");
  return trimCodePoints(visibleText.replace(/\s+/g, " ").trim(), maxLength);
}

function normalizeChatNickname(value, fallback) {
  return normalizeChatText(value || fallback, 16);
}

async function handleAccount(req, res, url) {
  if (url.pathname === "/account/register" && req.method === "POST") {
    const data = await readRequestData(req);
    const username = normalizeUsername(data.username);
    const password = String(data.password ?? "");

    if (username.length < 3 || password.length < 4) {
      send(res, 400, "invalid username or password");
      return;
    }

    try {
      await query("insert into accounts (id, username, password_hash) values ($1, $2, $3)", [
        crypto.randomUUID(),
        username,
        hashPassword(password),
      ]);
      send(res, 200, "");
    } catch (error) {
      if (error.code === "23505") {
        send(res, 409, "account already exists");
        return;
      }
      throw error;
    }
    return;
  }

  if (url.pathname === "/account/login" && req.method === "POST") {
    const data = await readRequestData(req);
    const username = normalizeUsername(data.username);
    const password = String(data.password ?? "");
    const result = await query("select * from accounts where username = $1", [username]);

    if (result.rowCount === 0 || !verifyPassword(password, result.rows[0].password_hash)) {
      send(res, 401, result.rowCount === 0 ? "account doesn't exist" : "invalid password");
      return;
    }

    const token = newToken();
    await withTransaction(async client => {
      await client.query("insert into auth_sessions (token, account_id) values ($1, $2)", [token, result.rows[0].id]);
      await client.query("update accounts set last_logged_in = now() where id = $1", [result.rows[0].id]);
    });
    sendJson(res, 200, { token });
    return;
  }

  if (url.pathname === "/account/info" && req.method === "GET") {
    const user = await requireUser(req, res);
    if (!user) {
      return;
    }

    const lastSessionSlot = await getLastSessionSlot(user.id, user.last_session_slot ?? -1);
    sendJson(res, 200, {
      username: user.username,
      lastSessionSlot,
      discordId: user.discord_id ?? "",
      googleId: user.google_id ?? "",
      hasAdminRole: false,
      chatNickname: user.chat_nickname ?? "",
    });
    return;
  }

  if (url.pathname === "/account/logout" && req.method === "GET") {
    const token = req.headers.authorization;
    if (token) {
      await query("delete from auth_sessions where token = $1", [token]);
    }
    send(res, 200, "");
    return;
  }

  if (url.pathname === "/account/changepw" && req.method === "POST") {
    const user = await requireUser(req, res);
    if (!user) {
      return;
    }
    const data = await readRequestData(req);
    const password = String(data.password ?? "");
    if (password.length < 4) {
      send(res, 400, "invalid password");
      return;
    }
    await query("update accounts set password_hash = $2 where id = $1", [user.id, hashPassword(password)]);
    send(res, 200, "");
    return;
  }

  return false;
}

function serializeChatMessage(row, user) {
  return {
    id: Number(row.id),
    nickname: row.nickname,
    body: row.body,
    createdAt: row.created_at,
    mine: row.account_id === user.id,
  };
}

async function pruneChatMessages() {
  await query(
    `
      delete from chat_messages
      where id < coalesce((
        select min(id)
        from (
          select id
          from chat_messages
          order by id desc
          limit $1
        ) retained
      ), 0)
    `,
    [chatRetainMessages],
  );
}

async function handleChat(req, res, url) {
  if (!url.pathname.startsWith("/chat/")) {
    return false;
  }

  const user = await requireUser(req, res);
  if (!user) {
    return;
  }

  if (url.pathname === "/chat/profile" && req.method === "GET") {
    sendJson(res, 200, {
      nickname: user.chat_nickname || user.username,
    });
    return;
  }

  if (url.pathname === "/chat/profile" && req.method === "POST") {
    const data = await readRequestData(req);
    const nickname = normalizeChatNickname(data.nickname, user.username);
    if (nickname.length === 0) {
      send(res, 400, "invalid nickname");
      return;
    }
    await query("update accounts set chat_nickname = $2 where id = $1", [user.id, nickname]);
    sendJson(res, 200, { nickname });
    return;
  }

  if (url.pathname === "/chat/messages" && req.method === "GET") {
    const after = Number(url.searchParams.get("after") ?? 0);
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? 30), 1), 50);

    if (after > 0) {
      const result = await query(
        `
          select id, account_id, nickname, body, created_at
          from chat_messages
          where id > $1
          order by id asc
          limit $2
        `,
        [after, limit],
      );
      sendJson(res, 200, { messages: result.rows.map(row => serializeChatMessage(row, user)) });
      return;
    }

    const result = await query(
      `
        select id, account_id, nickname, body, created_at
        from chat_messages
        order by id desc
        limit $1
      `,
      [limit],
    );
    sendJson(res, 200, { messages: result.rows.reverse().map(row => serializeChatMessage(row, user)) });
    return;
  }

  if (url.pathname === "/chat/message" && req.method === "POST") {
    const data = await readRequestData(req);
    const body = normalizeChatText(data.body ?? data.message, 180);
    const nickname = normalizeChatNickname(data.nickname, user.chat_nickname || user.username);

    if (!body) {
      send(res, 400, "empty message");
      return;
    }

    const recent = await query(
      "select exists(select 1 from chat_messages where account_id = $1 and created_at > now() - interval '900 milliseconds') as blocked",
      [user.id],
    );
    if (recent.rows[0]?.blocked) {
      send(res, 429, "too many messages");
      return;
    }

    const result = await query(
      `
        insert into chat_messages (account_id, nickname, body)
        values ($1, $2, $3)
        returning id, account_id, nickname, body, created_at
      `,
      [user.id, nickname, body],
    );

    if (nickname !== user.chat_nickname) {
      await query("update accounts set chat_nickname = $2 where id = $1", [user.id, nickname]);
    }
    await pruneChatMessages();

    sendJson(res, 200, { message: serializeChatMessage(result.rows[0], user) });
    return;
  }

  return false;
}

async function handleSavedata(req, res, url) {
  if (!url.pathname.startsWith("/savedata/")) {
    return false;
  }

  const user = await requireUser(req, res);
  if (!user) {
    return;
  }

  if (url.pathname === "/savedata/system/get" && req.method === "GET") {
    const result = await query("select data from system_saves where account_id = $1", [user.id]);
    if (result.rowCount === 0) {
      send(res, 404, "");
      return;
    }
    send(res, 200, result.rows[0].data);
    return;
  }

  if (url.pathname === "/savedata/system/update" && req.method === "POST") {
    const body = await readBody(req);
    await query(
      `
        insert into system_saves (account_id, data, trainer_id, secret_id)
        values ($1, $2, $3, $4)
        on conflict (account_id)
        do update set data = excluded.data, trainer_id = excluded.trainer_id, secret_id = excluded.secret_id, updated_at = now()
      `,
      [
        user.id,
        body,
        Number(url.searchParams.get("trainerId")) || null,
        Number(url.searchParams.get("secretId")) || null,
      ],
    );
    send(res, 200, "");
    return;
  }

  if (url.pathname === "/savedata/system/verify" && req.method === "GET") {
    sendJson(res, 200, { valid: true });
    return;
  }

  if (url.pathname === "/savedata/session/get" && req.method === "GET") {
    const slot = Number(url.searchParams.get("slot"));
    const result = await query(
      "select data from session_saves where account_id = $1 and slot = $2 and is_cleared = false",
      [user.id, slot],
    );
    if (result.rowCount === 0) {
      send(res, 404, "");
      return;
    }
    send(res, 200, result.rows[0].data);
    return;
  }

  if (url.pathname === "/savedata/session/update" && req.method === "POST") {
    const slot = Number(url.searchParams.get("slot"));
    const body = await readBody(req);
    await query(
      `
        insert into session_saves (account_id, slot, data, trainer_id, secret_id, is_cleared, is_victory)
        values ($1, $2, $3, $4, $5, false, false)
        on conflict (account_id, slot)
        do update set data = excluded.data, trainer_id = excluded.trainer_id, secret_id = excluded.secret_id,
          is_cleared = false, is_victory = false, updated_at = now()
      `,
      [
        user.id,
        slot,
        body,
        Number(url.searchParams.get("trainerId")) || null,
        Number(url.searchParams.get("secretId")) || null,
      ],
    );
    await query("update accounts set last_session_slot = $2 where id = $1", [user.id, slot]);
    send(res, 200, "");
    return;
  }

  if (url.pathname === "/savedata/session/delete" && req.method === "GET") {
    const slot = Number(url.searchParams.get("slot"));
    await query("delete from session_saves where account_id = $1 and slot = $2", [user.id, slot]);
    await updateLastSessionSlot(user.id);
    send(res, 200, "");
    return;
  }

  if (url.pathname === "/savedata/session/clear" && req.method === "POST") {
    const slot = Number(url.searchParams.get("slot"));
    const body = await readBody(req);
    await query(
      `
        insert into session_saves (account_id, slot, data, trainer_id, is_cleared, is_victory)
        values ($1, $2, $3, $4, true, true)
        on conflict (account_id, slot)
        do update set data = excluded.data, trainer_id = excluded.trainer_id, is_cleared = true,
          is_victory = true, updated_at = now()
      `,
      [user.id, slot, body || "{}", Number(url.searchParams.get("trainerId")) || null],
    );
    await updateLastSessionSlot(user.id);
    sendJson(res, 200, { success: true });
    return;
  }

  if (url.pathname === "/savedata/session/newclear" && req.method === "GET") {
    const slot = Number(url.searchParams.get("slot"));
    const isVictory = url.searchParams.get("isVictory") === "true";
    await query(
      "update session_saves set is_cleared = true, is_victory = $3, updated_at = now() where account_id = $1 and slot = $2",
      [user.id, slot, isVictory],
    );
    await updateLastSessionSlot(user.id);
    sendJson(res, 200, true);
    return;
  }

  if (url.pathname === "/savedata/updateall" && req.method === "POST") {
    const data = await readRequestData(req);
    const slot = Number(data.sessionSlotId);
    await withTransaction(async client => {
      await client.query(
        `
          insert into system_saves (account_id, data, trainer_id, secret_id)
          values ($1, $2, $3, $4)
          on conflict (account_id)
          do update set data = excluded.data, trainer_id = excluded.trainer_id, secret_id = excluded.secret_id, updated_at = now()
        `,
        [user.id, JSON.stringify(data.system), data.system?.trainerId ?? null, data.system?.secretId ?? null],
      );
      await client.query(
        `
          insert into session_saves (account_id, slot, data, is_cleared, is_victory)
          values ($1, $2, $3, false, false)
          on conflict (account_id, slot)
          do update set data = excluded.data, is_cleared = false, is_victory = false, updated_at = now()
        `,
        [user.id, slot, JSON.stringify(data.session)],
      );
      await client.query("update accounts set last_session_slot = $2 where id = $1", [user.id, slot]);
    });
    send(res, 200, "");
    return;
  }

  return false;
}

async function handleMisc(req, res, url) {
  if (url.pathname === "/game/titlestats" && req.method === "GET") {
    const accounts = await query("select count(*)::int as count from accounts");
    const battles = await query("select count(*)::int as count from session_saves");
    sendJson(res, 200, { playerCount: accounts.rows[0].count, battleCount: battles.rows[0].count });
    return;
  }

  if (url.pathname === "/daily/seed" && req.method === "GET") {
    send(res, 200, new Date().toISOString().slice(0, 10).replaceAll("-", ""));
    return;
  }

  if (url.pathname === "/daily/rankings" && req.method === "GET") {
    sendJson(res, 200, []);
    return;
  }

  if (url.pathname === "/daily/rankingpagecount" && req.method === "GET") {
    sendJson(res, 200, 1);
    return;
  }

  if (url.pathname.startsWith("/auth/") && url.pathname.endsWith("/logout") && req.method === "POST") {
    send(res, 200, "");
    return;
  }

  if (url.pathname === "/health" && req.method === "GET") {
    sendJson(res, 200, { ok: true });
    return;
  }

  return false;
}

let schemaReady;

async function ensureSchema() {
  schemaReady ??= initSchema();
  await schemaReady;
}

export async function handleRequest(req, res) {
  await ensureSchema();
  applyCors(req, res);
  if (req.method === "OPTIONS") {
    send(res, 200, "");
    return;
  }

  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
  const handled =
    (await handleAccount(req, res, url)) !== false
    || (await handleChat(req, res, url)) !== false
    || (await handleSavedata(req, res, url)) !== false
    || (await handleMisc(req, res, url)) !== false;

  if (!handled) {
    send(res, 404, "not found");
  }
}

export function createServer() {
  return http.createServer((req, res) => {
    handleRequest(req, res).catch(error => {
      console.error(error);
      if (res.headersSent) {
        res.end();
      } else {
        send(res, 500, "internal server error");
      }
    });
  });
}

async function startServer() {
  await ensureSchema();
  const server = createServer();
  server.listen(port, "0.0.0.0", () => {
    console.log(`TOL PokeRogue API listening on http://localhost:${port}`);
  });

  process.on("SIGINT", async () => {
    server.close();
    await pool.end();
    process.exit(0);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  startServer().catch(error => {
    console.error(error);
    process.exit(1);
  });
}
