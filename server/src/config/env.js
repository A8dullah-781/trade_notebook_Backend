const required = [
  "DATABASE_URL",
  "JWT_SECRET",
  "CLOUDINARY_CLOUD_NAME",
  "CLOUDINARY_API_KEY",
  "CLOUDINARY_API_SECRET",
  "RESEND_API_KEY",
  "CLIENT_URL",
  "GOOGLE_CLIENT_ID",
];

export function checkEnv() {
  const missing = required.filter((name) => !process.env[name]);
  if (missing.length > 0) {
    throw new Error(`Missing env variables: ${missing.join(", ")}`);
  }

  if (
    process.env.NODE_ENV === "test" &&
    !process.env.DATABASE_URL.endsWith("_test")
  ) {
    throw new Error("NODE_ENV=test requires a DATABASE_URL ending with _test");
  }
}