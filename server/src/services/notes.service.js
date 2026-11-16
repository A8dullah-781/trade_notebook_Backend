import pool from '../config/db.js'
import { ApiError } from '../utils/ApiError.js';
import {fromCents, toCents} from '../utils/money.js'

export async function saveNote(userId, date, didToday, shouldDoNext) {
  const result = await pool.query(
    `INSERT INTO daily_notes (user_id, note_date, did_today, should_do_next)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (user_id, note_date)
     DO UPDATE SET did_today = EXCLUDED.did_today,
                   should_do_next = EXCLUDED.should_do_next
     RETURNING to_char(note_date, 'YYYY-MM-DD') AS note_date,
               did_today,
               should_do_next`,
    [userId, date, didToday, shouldDoNext],
  );

  return result.rows[0];
}

export async function getNotes(userId, q) {
  const userResult = await pool.query(
    `SELECT timezone FROM users WHERE id = $1`,
    [userId],
  );

  const timezone = userResult.rows[0]?.timezone;

  if (!timezone) {
    throw new ApiError(404, "User not found");
  }

  const result = await pool.query(
    `SELECT to_char(n.note_date, 'YYYY-MM-DD') AS date,
            n.did_today,
            n.should_do_next,
            COALESCE(t.total, 0) AS total
     FROM daily_notes n
     LEFT JOIN (
       SELECT to_char(exit_time AT TIME ZONE $2, 'YYYY-MM-DD') AS day,
              SUM(pnl_amount) AS total
       FROM trades
       WHERE user_id = $1
       GROUP BY day
     ) t ON t.day = to_char(n.note_date, 'YYYY-MM-DD')
     WHERE n.user_id = $1
       AND ($3::text = ''
            OR n.did_today ILIKE '%' || $3::text || '%'
            OR n.should_do_next ILIKE '%' || $3::text || '%')
     ORDER BY n.note_date DESC`,
    [userId, timezone, q],
  );

  return result.rows.map((row) => ({
    date: row.date,
    didToday: row.did_today,
    shouldDoNext: row.should_do_next,
    pnl: fromCents(toCents(row.total)),
  }));
}

export async function deleteNote(userId, date){
   const result = await pool.query(
    `DELETE FROM daily_notes WHERE user_id = $1 AND note_date = $2 RETURNING note_date`,
    [userId, date]
   );

   if(result.rows.length === 0){
    throw new ApiError(404, 'Note not found')
   }

}