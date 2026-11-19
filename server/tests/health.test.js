import request from "supertest";
import app from "../src/app.js";
import { closePool } from "./helpers/db.js";

afterAll(async () => {
  await closePool();
});

test("GET /health returns ok", async () => {
  const response = await request(app).get("/health");
  expect(response.status).toBe(200);
  expect(response.body).toEqual({ status: "ok" });
});

test("unknown route returns 404", async () => {
  const response = await request(app).get("/not-a-route");
  expect(response.status).toBe(404);
});