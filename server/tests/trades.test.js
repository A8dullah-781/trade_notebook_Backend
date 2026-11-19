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

function validTrade(strategyId) {
  return {
    pair: "EURUSD",
    direction: "long",
    entry_time: "2026-10-23T08:30",
    exit_time: "2026-10-23T11:05",
    entry_price: 1.085,
    exit_price: 1.0904,
    stop_loss: 1.082,
    take_profit: 1.091,
    amount: 88,
    strategy_id: strategyId,
    followed_strategy: true,
  };
}

test("POST /trades saves a trade", async () => {
  const { token, userId, strategyId } = await createTestUser();

  const response = await request(app)
    .post("/trades")
    .set("Authorization", `Bearer ${token}`)
    .send(validTrade(strategyId));

  expect(response.status).toBe(201);
  expect(response.body.message).toBe("Trade saved");

  const result = await pool.query(
    "SELECT pnl_amount FROM trades WHERE user_id = $1",
    [userId]
  );
  expect(result.rows.length).toBe(1);
  expect(Number(result.rows[0].pnl_amount)).toBe(88);
});

test("POST /trades without a token returns 401", async () => {
  const response = await request(app).post("/trades").send({});
  expect(response.status).toBe(401);
});

test("POST /trades with a bad direction returns 400", async () => {
  const { token, strategyId } = await createTestUser();

  const response = await request(app)
    .post("/trades")
    .set("Authorization", `Bearer ${token}`)
    .send({ ...validTrade(strategyId), direction: "up" });

  expect(response.status).toBe(400);
});

async function seedTrades(userId, strategyId, howMany) {
  await pool.query(
    `INSERT INTO trades
      (user_id, pair, direction, entry_time, exit_time,
       entry_price, exit_price, stop_loss, take_profit,
       pnl_amount, strategy_id, followed_strategy)
     SELECT $1, 'EURUSD', 'long', NOW() - INTERVAL '2 hours', NOW() - INTERVAL '1 hour',
            1.085, 1.0904, 1.082, 1.091, 88, $2, true
     FROM generate_series(1, $3)`,
    [userId, strategyId, howMany]
  );
}

test("unverified user can add the 20th trade", async () => {
  const { token, userId, strategyId } = await createTestUser();
  await seedTrades(userId, strategyId, 19);

  const response = await request(app)
    .post("/trades")
    .set("Authorization", `Bearer ${token}`)
    .send(validTrade(strategyId));

  expect(response.status).toBe(201);
});

test("unverified user with 20 trades gets 403 on the 21st", async () => {
  const { token, userId, strategyId } = await createTestUser();
  await seedTrades(userId, strategyId, 20);

  const response = await request(app)
    .post("/trades")
    .set("Authorization", `Bearer ${token}`)
    .send(validTrade(strategyId));

  expect(response.status).toBe(403);
  expect(response.body.code).toBe("EMAIL_NOT_VERIFIED");
});

test("verified user with 20 trades can add the 21st", async () => {
  const { token, userId, strategyId } = await createTestUser();
  await pool.query("UPDATE users SET email_verified = true WHERE id = $1", [userId]);
  await seedTrades(userId, strategyId, 20);

  const response = await request(app)
    .post("/trades")
    .set("Authorization", `Bearer ${token}`)
    .send(validTrade(strategyId));

  expect(response.status).toBe(201);
});