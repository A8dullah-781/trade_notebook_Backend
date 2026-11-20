import { Router } from "express";
import { authMiddleware } from "../middleware/auth.js";
import { strategies, cStrategies, dStrategy } from "../controllers/strategies.controller.js";

const router = Router()

router.get('/', authMiddleware, strategies)
router.post('/', authMiddleware,cStrategies)
router.delete("/:id", authMiddleware, dStrategy);
export default router