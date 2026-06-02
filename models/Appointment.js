import mongoose from "mongoose";

const appointmentSchema = new mongoose.Schema({
  patientId: { type: String, unique: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  doctorId: { type: mongoose.Schema.Types.ObjectId, ref: "Doctor" },
  patientName: String,
  doctorName: String,
  date: String,
  time: String,
  symptoms: String,
  fee: Number,
  status: { type: String, enum: ["Pending", "Confirmed", "Cancelled", "Completed", "Rejected"], default: "Pending" },
}, { timestamps: true });

export default mongoose.model("Appointment", appointmentSchema);
