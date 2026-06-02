import mongoose from "mongoose";

const pharmacyOrderSchema = new mongoose.Schema({
  orderId: { type: String, unique: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  itemName: String,
  category: String,
  price: Number,
  quantity: { type: Number, default: 1 },
  patientName: String,
  status: { type: String, enum: ["Pending", "Confirmed", "Completed", "Cancelled"], default: "Pending" },
}, { timestamps: true });

export default mongoose.model("PharmacyOrder", pharmacyOrderSchema);
