import mongoose from "mongoose";

const doctorSchema = new mongoose.Schema({
  name: String,
  specialization: String,
  experience: Number,
  fee: Number,
  available: { type: Boolean, default: true },
  image: String,
  gender: String,
  rating: { type: Number, default: 4.5 },
  timings: { type: [String], default: ["09:00 AM", "10:00 AM", "11:00 AM", "02:00 PM", "03:00 PM", "04:00 PM"] },
}, { timestamps: true });

export default mongoose.model("Doctor", doctorSchema);
