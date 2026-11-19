import dotenv from "dotenv";

dotenv.config({ path: ".env.test" });

if (!process.env.DATABASE_URL || !process.env.DATABASE_URL.endsWith("_test")) {
  throw new Error("Refusing to run tests: DATABASE_URL must end with _test");
}