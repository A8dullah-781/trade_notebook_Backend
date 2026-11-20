import pool from "../config/db.js";
import { ApiError } from "../utils/ApiError.js";

export async function getStrategies(userId) {
  const result = await pool.query(
    `SELECT id, name FROM strategies WHERE user_id = $1 ORDER BY id`,
    [userId],
  );

  return result.rows;
}

export async function createStrategies(userId, name) {
  try {

    const result = await pool.query(
      `INSERT INTO strategies (user_id, name) VALUES ($1, $2) RETURNING id, name`,
      [userId, name],
    );

    return result.rows[0];

  } catch (err) {
    
    if(err.code === "23505"){
        throw new ApiError(409, "Strategy already exists");
    }

    throw err;
  }
}

export const deleteStrategy = async (userId, id) => {
  try {
    const r = await pool.query(
      "DELETE FROM strategies WHERE id = $1 AND user_id = $2",
      [id, userId]
    );
    if (r.rowCount === 0) throw new ApiError(404, "Strategy not found");
  } catch (err) {
    if (err.code === "23503") {
      // foreign key: trades still use it
      const { rows } = await pool.query(
        "SELECT COUNT(*)::int AS n FROM trades WHERE strategy_id = $1 AND user_id = $2",
        [id, userId]
      );
      const n = rows[0].n;
      throw new ApiError(409, `Used by ${n} trade${n === 1 ? "" : "s"}`);
    }
    throw err;
  }
};