import mongoose from "mongoose";

const packagingSchema = new mongoose.Schema({
  batchNo: { type: String, required: true },
  product: { type: String, default: "" },
  market: { type: String, enum: ["India", "US"], required: true },
  qrCode: { type: String, default: "" },               // India
  scheduleH1Warning: { type: Boolean, default: false },  // India
  serialData: { type: String, default: "" },             // US serialization export
  variancePercent: { type: Number, default: 0 },         // reconciliation variance
  released: { type: Boolean, default: false },
}, { timestamps: true });

export default mongoose.model("PharmaPackagingRun", packagingSchema);
