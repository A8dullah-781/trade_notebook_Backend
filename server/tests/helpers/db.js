import pool from "../../src/config/db.js";

export async function cleanDatabase() {
  await pool.query("DELETE FROM users");
}

export async function closePool() {
  await pool.end();
}