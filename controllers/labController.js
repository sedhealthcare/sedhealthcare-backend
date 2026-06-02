import LabBooking from "../models/LabBooking.js";
import LabTest from "../models/LabTest.js";
import { getNextId } from "../models/Counter.js";

export const getLabTests = async (req, res) => res.json(await LabTest.find({ available: true }).sort({ createdAt: -1 }));
export const getAllLabTests = async (req, res) => res.json(await LabTest.find().sort({ createdAt: -1 }));
export const createLabTest = async (req, res) => res.status(201).json(await LabTest.create(req.body));
export const updateLabTest = async (req, res) => res.json(await LabTest.findByIdAndUpdate(req.params.id, req.body, { new: true }));
export const deleteLabTest = async (req, res) => { await LabTest.findByIdAndDelete(req.params.id); res.json({ message: "Deleted" }); };

export const bookLab = async (req, res) => {
  const bookingId = await getNextId("lab", "LAB");
  const booking = await LabBooking.create({ ...req.body, userId: req.user.id, bookingId });
  res.status(201).json(booking);
};

export const getMyLabs = async (req, res) => res.json(await LabBooking.find({ userId: req.user.id }).sort({ createdAt: -1 }));

export const getAllLabBookings = async (req, res) => {
  const { search, status } = req.query;
  const q = {};
  if (status && status !== "All") q.status = status;
  if (search) q.$or = [
    { bookingId: { $regex: search, $options: "i" } },
    { testName: { $regex: search, $options: "i" } },
    { patientName: { $regex: search, $options: "i" } },
  ];
  res.json(await LabBooking.find(q).sort({ createdAt: -1 }));
};

export const updateLabBooking = async (req, res) =>
  res.json(await LabBooking.findByIdAndUpdate(req.params.id, req.body, { new: true }));
