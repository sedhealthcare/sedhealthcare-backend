import mongoose from "mongoose";

const labTestSchema = new mongoose.Schema({
  name: { type: String, required: true },
  price: Number,
  description: String,
  image: { type: String, default: "🧪" },
  homeCollection: { type: Boolean, default: true },
  available: { type: Boolean, default: true },
}, { timestamps: true });

export default mongoose.model("LabTest", labTestSchema);
