import 'dotenv/config'
import pool from '../config/db.js';
import { findStaleUsers, deleteStaleUser } from "../services/cleanup.service.js";

async function runCleanup() {
  const users = await findStaleUsers(30);

  let deleted = 0;
  let skipped = 0;
  let failed = 0;

  for (const user of users) {
    try {
      const ok = await deleteStaleUser(user);
      if (ok) {
        deleted++;
      } else {
        skipped++;
      }
    } catch (err) {
      failed++;
      console.error(`Cleanup failed for user ${user.id}:`, err.message);
    }
  }

  console.log(
    `Cleanup done. Found: ${users.length}, deleted: ${deleted}, skipped: ${skipped}, failed: ${failed}`,
  );

  if (failed > 0) {
    process.exitCode = 1;
  }
}

runCleanup()
  .catch((err) => {
    console.error("Cleanup crashed:", err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });