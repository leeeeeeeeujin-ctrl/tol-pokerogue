import crypto from "node:crypto";

const HASH_PREFIX = "pbkdf2-sha256";
const ITERATIONS = 120000;
const KEY_LENGTH = 32;

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.pbkdf2Sync(password, salt, ITERATIONS, KEY_LENGTH, "sha256").toString("hex");
  return `${HASH_PREFIX}$${ITERATIONS}$${salt}$${hash}`;
}

export function verifyPassword(password, storedHash) {
  const [prefix, iterationsText, salt, hash] = storedHash.split("$");
  if (prefix !== HASH_PREFIX || !iterationsText || !salt || !hash) {
    return false;
  }

  const iterations = Number(iterationsText);
  if (!Number.isInteger(iterations) || iterations <= 0) {
    return false;
  }

  const expected = Buffer.from(hash, "hex");
  const actual = crypto.pbkdf2Sync(password, salt, iterations, expected.length, "sha256");
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

export function newToken() {
  return crypto.randomBytes(32).toString("base64url");
}
