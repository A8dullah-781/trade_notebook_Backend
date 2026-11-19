import request from "supertest";
import app from "../../src/app.js";
import pool from "../../src/config/db.js";

export async function createTestUser(email = "trader@example.com") {
  const password = "password123";

  await request(app)
    .post("/auth/signup")
    .send({ name: "Trader", email, password, timezone: "UTC" });

  const login = await request(app).post("/auth/login").send({ email, password });

  const token = login.body.data.token;
  const userId = login.body.data.user.id;

  const strategy = await pool.query(
    "SELECT id FROM strategies WHERE user_id = $1 ORDER BY id LIMIT 1",
    [userId]
  );

  return { token, userId, strategyId: strategy.rows[0].id };
}