import Doctor from "../models/Doctor.js";
import Appointment from "../models/Appointment.js";
import LabTest from "../models/LabTest.js";
import Pharmacy from "../models/Pharmacy.js";
import User from "../models/User.js";

export const getStats = async (req, res) => {
  const [doctors, appts, labs, pharmacy, users, pending] = await Promise.all([
    Doctor.countDocuments({ available: true }),
    Appointment.countDocuments(),
    LabTest.countDocuments({ available: true }),
    Pharmacy.countDocuments({ available: true }),
    User.countDocuments(),
    Appointment.countDocuments({ status: "Pending" }),
  ]);
  res.json({ doctors, appts, labs, pharmacy, users, pending });
};

export const getDashboardCounts = async (req, res) => {
  const [doctors, appts, labs, pharmacy] = await Promise.all([
    Doctor.countDocuments({ available: true }),
    Appointment.countDocuments({ userId: req.user.id }),
    LabTest.countDocuments({ available: true }),
    Pharmacy.countDocuments({ available: true }),
  ]);
  res.json({ doctors, appts, labs, pharmacy });
};
