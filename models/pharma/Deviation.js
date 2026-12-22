import mongoose from "mongoose";

const deviationSchema = new mongoose.Schema({
  number: { type: String, required: true, unique: true },
  batchNo: { type: String, default: "" },
  product: { type: String, default: "" },
  title: { type: String, default: "" },
  category: { type: String, default: "General" }, // e.g. "Yield", "Sterility"
  severity: { type: String, enum: ["Critical", "Major", "Minor"], required: true },
  status: { type: String, enum: ["Open", "Closed"], default: "Open" },
  rev: { type: Number, default: 0 },
  closedReason: { type: String, default: "" },
}, { timestamps: true });

deviationSchema.methods.canonical = function () {
  return { number: this.number, batchNo: this.batchNo, severity: this.severity, status: this.status };
};

export default mongoose.model("PharmaDeviation", deviationSchema);
