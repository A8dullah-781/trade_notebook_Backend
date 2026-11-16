import pool from '../config/db.js'
import { deleteImage } from './image.service.js';

export async function findStaleUsers(days) {
  const result = await pool.query(
    `SELECT u.id, u.avatar_public_id
     FROM users u
     WHERE u.email_verified = false
       AND u.created_at < NOW() - ($1 * INTERVAL '1 day')
       AND NOT EXISTS (SELECT 1 FROM trades t WHERE t.user_id = u.id)
       AND NOT EXISTS (SELECT 1 FROM daily_notes n WHERE n.user_id = u.id)`,
    [days],
  );

  return result.rows;
}

export async function deleteStaleUser(user) {
  if (user.avatar_public_id) {
    await deleteImage(user.avatar_public_id);
  }

  const result = await pool.query(
    `DELETE FROM users u
     WHERE u.id = $1
       AND u.email_verified = false
       AND NOT EXISTS (SELECT 1 FROM trades t WHERE t.user_id = u.id)
       AND NOT EXISTS (SELECT 1 FROM daily_notes n WHERE n.user_id = u.id)
     RETURNING u.id`,
    [user.id],
  );

  return result.rows.length === 1;
}