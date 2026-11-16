import { Router } from "express";
import {authMiddleware} from '../middleware/auth.js';
import { sNote, gNotes, dNote } from "../controllers/notes.controller.js";

const router = Router();

router.put("/:date", authMiddleware, sNote);
router.get("/", authMiddleware, gNotes);
router.delete("/:date", authMiddleware, dNote);

export default router;