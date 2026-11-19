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

async function insertTrade(userId, strategyId, exitTime, pnl, followed) {
  await pool.query(
    `INSERT INTO trades
      (user_id, pair, direction, entry_time, exit_time,
       entry_price, exit_price, stop_loss, take_profit,
       pnl_amount, strategy_id, followed_strategy)
     VALUES ($1, 'EURUSD', 'long', $2::timestamptz - INTERVAL '1 hour', $2::timestamptz,
             1.085, 1.0904, 1.082, 1.091, $3, $4, $5)`,
    [userId, exitTime, pnl, strategyId, followed]
  );
}

test("GET /dashboard/summary without a token returns 401", async () => {
  const response = await request(app).get("/dashboard/summary?month=2026-10");
  expect(response.status).toBe(401);
});

test("GET /dashboard/summary with a bad month returns 400", async () => {
  const { token } = await createTestUser();
  const response = await request(app)
    .get("/dashboard/summary?month=2026-13")
    .set("Authorization", `Bearer ${token}`);
  expect(response.status).toBe(400);
});

test("GET /dashboard/summary for an empty month", async () => {
  const { token } = await createTestUser();
  const response = await request(app)
    .get("/dashboard/summary?month=2026-10")
    .set("Authorization", `Bearer ${token}`);

  expect(response.status).toBe(200);
  const data = response.body.data;
  expect(Number(data.netPnl)).toBe(0);
  expect(data.tradingDays).toBe(0);
  expect(data.bestDay).toBeNull();
  expect(data.discipline.score).toBeNull();
});

test("GET /dashboard/summary adds up seeded trades", async () => {
  const { token, userId, strategyId } = await createTestUser();
  await insertTrade(userId, strategyId, "2026-10-05T12:00:00Z", 88, true);
  await insertTrade(userId, strategyId, "2026-10-06T12:00:00Z", -50, false);
  await insertTrade(userId, strategyId, "2026-10-07T12:00:00Z", 62, true);

  const response = await request(app)
    .get("/dashboard/summary?month=2026-10")
    .set("Authorization", `Bearer ${token}`);

  expect(response.status).toBe(200);
  const data = response.body.data;
  expect(Number(data.netPnl)).toBe(100);
  expect(data.tradingDays).toBe(3);
  expect(data.winDays).toBe(2);
  expect(data.lossDays).toBe(1);
  expect(Number(data.bestDay.total)).toBe(88);
  expect(Number(data.profitFactor)).toBe(3);
  expect(Number(data.maxDrawdown)).toBe(-50);
  expect(data.discipline.score).toBe(67);
  expect(Number(data.discipline.followedPnl)).toBe(150);
  expect(Number(data.discipline.skippedPnl)).toBe(-50);
});