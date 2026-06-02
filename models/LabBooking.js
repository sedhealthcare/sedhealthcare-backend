import mongoose from "mongoose";

const labBookingSchema = new mongoose.Schema({
  bookingId: { type: String, unique: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  testName: String,
  patientName: String,
  price: Number,
  date: String,
  homeCollection: Boolean,
  status: { type: String, enum: ["Pending", "Confirmed", "Completed", "Cancelled"], default: "Pending" },
}, { timestamps: true });

export default mongoose.model("LabBooking", labBookingSchema);
