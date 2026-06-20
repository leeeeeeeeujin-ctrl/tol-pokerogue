import { initSchema, pool } from "./db.mjs";

try {
  await initSchema();
  console.log("Database schema is ready.");
} finally {
  await pool.end();
}
