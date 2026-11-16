import jwt from "jsonwebtoken";
import pool from "../config/db.js";
import { ApiError } from "../utils/ApiError.js";

export async function authMiddleware(req, res, next) {
  try {
    const header = req.headers.authorization;

    if (!header || !header.startsWith("Bearer ")) {
      throw new ApiError(401, "Not authenticated");
    }

    const token = header.split(" ")[1];

    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (err) {
      throw new ApiError(401, "Not authenticated");
    }

    const result = await pool.query(
      `SELECT token_version FROM users WHERE id = $1`,
      [decoded.id]
    );

    const row = result.rows[0];

    if (!row || row.token_version !== decoded.tv) {
      throw new ApiError(401, "Not authenticated");
    }

    req.user = { id: decoded.id };
    next();
  } catch (err) {
    next(err);
  }
}