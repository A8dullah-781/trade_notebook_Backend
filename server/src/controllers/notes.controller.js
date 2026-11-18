import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";

import { DateTime } from "luxon";
import { saveNote, getNotes, deleteNote } from "../services/notes.service.js";

export const sNote = asyncHandler(async (req, res) => {
  const { date } = req.params;
  const { did_today, should_do_next } = req.body;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !DateTime.fromISO(date).isValid) {
    throw new ApiError(400, "Date must be a real date like 2026-11-14");
  }

  if (typeof did_today !== "string" || typeof should_do_next !== "string") {
    throw new ApiError(400, "Both note fields must be text");
  }

  const didToday = did_today.trim();
  const shouldDoNext = should_do_next.trim();

  if (didToday.length > 1000 || shouldDoNext.length > 1000) {
    throw new ApiError(400, "Each note field must be under 1000 characters");
  }

  if (didToday === "" && shouldDoNext === "") {
    throw new ApiError(400, "Write something in at least one field");
  }

  const note = await saveNote(req.user.id, date, didToday, shouldDoNext);
  return new ApiResponse(200, note, "Note saved").send(res);
});

export const gNotes = asyncHandler(async (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";

  const before =
    typeof req.query.before === "string" && req.query.before.trim() !== ""
      ? req.query.before.trim()
      : null;

  if (before !== null && !/^\d{4}-\d{2}-\d{2}$/.test(before)) {
    throw new ApiError(400, "Invalid before date");
  }

  const notes = await getNotes(req.user.id, q, before);
  return new ApiResponse(200, notes, "Notes fetched").send(res);
});

export const dNote = asyncHandler(async (req, res) => {
  const { date } = req.params;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !DateTime.fromISO(date).isValid) {
    throw new ApiError(400, "Date must be a real date like 2026-11-14");
  }

  await deleteNote(req.user.id, date);

  return new ApiResponse(200, null, "Note deleted").send(res);
});