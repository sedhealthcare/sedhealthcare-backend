import Appointment from "../models/Appointment.js";
import { getNextId } from "../models/Counter.js";

export const createAppointment = async (req, res) => {
  const patientId = await getNextId("patient", "PAT");
  const appt = await Appointment.create({ ...req.body, userId: req.user.id, patientId });
  res.status(201).json(appt);
};

export const getMyAppointments = async (req, res) =>
  res.json(await Appointment.find({ userId: req.user.id }).sort({ createdAt: -1 }));

export const getAllAppointments = async (req, res) => {
  const { search, status } = req.query;
  const q = {};
  if (status && status !== "All") q.status = status;
  if (search) q.$or = [
    { patientId: { $regex: search, $options: "i" } },
    { patientName: { $regex: search, $options: "i" } },
    { doctorName: { $regex: search, $options: "i" } },
  ];
  res.json(await Appointment.find(q).sort({ createdAt: -1 }));
};

export const updateAppointment = async (req, res) =>
  res.json(await Appointment.findByIdAndUpdate(req.params.id, req.body, { new: true }));

export const deleteAppointment = async (req, res) => {
  await Appointment.findByIdAndDelete(req.params.id);
  res.json({ message: "Deleted" });
};
