import mongoose from "mongoose";

// IP (India) / USP (US) specification by market.
const labSpecSchema = new mongoose.Schema({
  product: { type: String, required: true },
  market: { type: String, enum: ["India", "US"], required: true },
  method: { type: String, enum: ["IP", "USP"], required: true }, // India⇒IP, US⇒USP
  analyte: { type: String, required: true }, // e.g. "Assay"
  lower: { type: Number, required: true },
  upper: { type: Number, required: true },
  unit: { type: String, default: "%" },
  decimals: { type: Number, default: 1 },
}, { timestamps: true });

labSpecSchema.index({ product: 1, market: 1, analyte: 1 }, { unique: true });

export default mongoose.model("PharmaLabSpec", labSpecSchema);
