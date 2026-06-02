import express from "express";
import { protect, adminOnly } from "../middleware/auth.js";
import { getStats, getDashboardCounts } from "../controllers/adminController.js";
const router = express.Router();
router.get("/stats", protect, adminOnly, getStats);
router.get("/dashboard-counts", protect, getDashboardCounts);
export default router;
