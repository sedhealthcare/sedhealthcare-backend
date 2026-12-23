import mongoose from "mongoose";

const capaSchema = new mongoose.Schema({
  number: { type: String, required: true, unique: true },
  batchNo: { type: String, default: "" },
  product: { type: String, default: "" },
  title: { type: String, default: "" },
  severity: { type: String, enum: ["Critical", "Major", "Minor"], default: "Major" },
  status: { type: String, enum: ["Open", "Closed"], default: "Open" },
  rev: { type: Number, default: 0 },
  closedReason: { type: String, default: "" },
}, { timestamps: true });

capaSchema.methods.canonical = function () {
  return { number: this.number, batchNo: this.batchNo, severity: this.severity, status: this.status };
};

export default mongoose.model("PharmaCAPA", capaSchema);
