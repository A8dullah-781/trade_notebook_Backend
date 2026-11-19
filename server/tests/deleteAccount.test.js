import request from "supertest";
import app from "../src/app.js";
import pool from "../src/config/db.js";
import { cleanDatabase, closePool } from "./helpers/db.js";
import { createTestUser } from "./helpers/auth.js";

beforeEach(async () => {
  await cleanDatabase();
});

afterAll(async () => {
  await closePool();
});

async function countRows(table, userId) {
  const column = table === "users" ? "id" : "user_id";
  const result = await pool.query(
    `SELECT COUNT(*) FROM ${table} WHERE ${column} = $1`,
    [userId]
  );
  return Number(result.rows[0].count);
}

test("DELETE /me without a token returns 401", async () => {
  const response = await request(app).delete("/me").send({ password: "password123" });
  expect(response.status).toBe(401);
});

test("DELETE /me with an empty body returns 400", async () => {
  const { token } = await createTestUser();
  const response = await request(app)
    .delete("/me")
    .set("Authorization", `Bearer ${token}`)
    .send({});
  expect(response.status).toBe(400);
});

test("DELETE /me with a wrong password returns 400 and keeps the user", async () => {
  const { token, userId } = await createTestUser();
  const response = await request(app)
    .delete("/me")
    .set("Authorization", `Bearer ${token}`)
    .send({ password: "wrongpassword" });

  expect(response.status).toBe(400);
  expect(await countRows("users", userId)).toBe(1);
});

test("DELETE /me with the right password removes the user and their data", async () => {
  const { token, userId, strategyId } = await createTestUser();
  await pool.query(
    `INSERT INTO trades
      (user_id, pair, direction, entry_time, exit_time,
       entry_price, exit_price, stop_loss, take_profit,
       pnl_amount, strategy_id, followed_strategy)
     VALUES ($1, 'EURUSD', 'long', NOW() - INTERVAL '2 hours', NOW() - INTERVAL '1 hour',
             1.085, 1.0904, 1.082, 1.091, 88, $2, true)`,
    [userId, strategyId]
  );

  const response = await request(app)
    .delete("/me")
    .set("Authorization", `Bearer ${token}`)
    .send({ password: "password123" });

  expect(response.status).toBe(200);
  expect(response.body.message).toBe("Account deleted");
  expect(await countRows("users", userId)).toBe(0);
  expect(await countRows("strategies", userId)).toBe(0);
  expect(await countRows("trades", userId)).toBe(0);
});