import mongoose from "mongoose";

const pharmacySchema = new mongoose.Schema({
  name: { type: String, required: true },
  category: { type: String, enum: ["Tablets", "Syrup", "Cosmetics", "Medicines"], default: "Medicines" },
  price: Number,
  quantity: { type: Number, default: 0 },
  description: String,
  image: { type: String, default: "💊" },
  available: { type: Boolean, default: true },
}, { timestamps: true });

export default mongoose.model("Pharmacy", pharmacySchema);
