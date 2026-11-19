import pool from "../src/config/db.js";
import { cleanDatabase, closePool } from "./helpers/db.js";

beforeEach(async () => {
  await cleanDatabase();
});

afterAll(async () => {
  await closePool();
});

test("users table is empty after clean", async () => {
  const result = await pool.query("SELECT COUNT(*) FROM users");
  expect(Number(result.rows[0].count)).toBe(0);
});

test("pairs are not touched by clean", async () => {
  const result = await pool.query("SELECT COUNT(*) FROM pairs");
  expect(Number(result.rows[0].count)).toBe(516);
});