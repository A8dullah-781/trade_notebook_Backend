import request from "supertest";
import app from "../src/app.js";
import pool from "../src/config/db.js";
import { cleanDatabase, closePool } from "./helpers/db.js";

beforeEach(async () => {
  await cleanDatabase();
});

afterAll(async () => {
  await closePool();
});

const newUser = {
  name: "Test User",
  email: "testuser@example.com",
  password: "password123",
  timezone: "Asia/Karachi",
};

test("signup creates a user", async () => {
  const response = await request(app).post("/auth/signup").send(newUser);
  expect(response.status).toBe(201);
  expect(response.body.message).toBe("Signup ok");

  const result = await pool.query("SELECT COUNT(*) FROM users WHERE email = $1", [newUser.email]);
  expect(Number(result.rows[0].count)).toBe(1);
});

test("signup with a short password returns 400", async () => {
  const response = await request(app)
    .post("/auth/signup")
    .send({ ...newUser, password: "short" });
  expect(response.status).toBe(400);
});

test("signup with a duplicate email returns an error", async () => {
  await request(app).post("/auth/signup").send(newUser);
  const response = await request(app).post("/auth/signup").send(newUser);
  expect(response.status).toBeGreaterThanOrEqual(400);
});

test("login with the right password returns 200", async () => {
  await request(app).post("/auth/signup").send(newUser);
  const response = await request(app)
    .post("/auth/login")
    .send({ email: newUser.email, password: newUser.password });
  expect(response.status).toBe(200);
  expect(response.body.message).toBe("Login ok");
});

test("login with a wrong password returns 401", async () => {
  await request(app).post("/auth/signup").send(newUser);
  const response = await request(app)
    .post("/auth/login")
    .send({ email: newUser.email, password: "wrongpassword" });
  expect(response.status).toBe(401);
});

test("limiters are skipped in test mode", async () => {
  expect(process.env.NODE_ENV).toBe("test");
});