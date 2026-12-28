import { Router } from "express";
import { getPass, reportRound } from "../controllers/cityController.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

router.post("/pass", requireAuth, getPass);
router.post("/results", reportRound);

export default router;
