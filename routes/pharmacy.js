import express from "express";
import { protect, adminOnly } from "../middleware/auth.js";
import {
  getPharmacy, getAllPharmacy, createPharmacy, updatePharmacy, deletePharmacy,
  createOrder, getMyOrders, getAllOrders, updateOrder
} from "../controllers/pharmacyController.js";

const router = express.Router();
router.get("/", getPharmacy);
router.get("/all", protect, adminOnly, getAllPharmacy);
router.post("/", protect, adminOnly, createPharmacy);
router.put("/:id", protect, adminOnly, updatePharmacy);
router.delete("/:id", protect, adminOnly, deletePharmacy);

router.post("/order", protect, createOrder);
router.get("/my-orders", protect, getMyOrders);
router.get("/orders/all", protect, adminOnly, getAllOrders);
router.put("/orders/:id", protect, updateOrder);
export default router;
