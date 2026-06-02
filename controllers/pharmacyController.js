import Pharmacy from "../models/Pharmacy.js";
import PharmacyOrder from "../models/PharmacyOrder.js";
import { getNextId } from "../models/Counter.js";

export const getPharmacy = async (req, res) => {
  const { category, search } = req.query;
  const q = { available: true };
  if (category && category !== "All") q.category = category;
  if (search) q.name = { $regex: search, $options: "i" };
  res.json(await Pharmacy.find(q).sort({ createdAt: -1 }));
};

export const getAllPharmacy = async (req, res) => res.json(await Pharmacy.find().sort({ createdAt: -1 }));
export const createPharmacy = async (req, res) => res.status(201).json(await Pharmacy.create(req.body));
export const updatePharmacy = async (req, res) => res.json(await Pharmacy.findByIdAndUpdate(req.params.id, req.body, { new: true }));
export const deletePharmacy = async (req, res) => { await Pharmacy.findByIdAndDelete(req.params.id); res.json({ message: "Deleted" }); };

export const createOrder = async (req, res) => {
  const orderId = await getNextId("pharmacy", "PHR");
  const order = await PharmacyOrder.create({ ...req.body, userId: req.user.id, orderId });
  res.status(201).json(order);
};

export const getMyOrders = async (req, res) =>
  res.json(await PharmacyOrder.find({ userId: req.user.id }).sort({ createdAt: -1 }));

export const getAllOrders = async (req, res) => {
  const { search, status } = req.query;
  const q = {};
  if (status && status !== "All") q.status = status;
  if (search) q.$or = [
    { orderId: { $regex: search, $options: "i" } },
    { itemName: { $regex: search, $options: "i" } },
    { patientName: { $regex: search, $options: "i" } },
  ];
  res.json(await PharmacyOrder.find(q).sort({ createdAt: -1 }));
};

export const updateOrder = async (req, res) =>
  res.json(await PharmacyOrder.findByIdAndUpdate(req.params.id, req.body, { new: true }));
