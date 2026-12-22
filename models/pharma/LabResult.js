import mongoose from "mongoose";

const labResultSchema = new mongoose.Schema({
  batchNo: { type: String, required: true },
  product: { type: String, required: true },
  market: { type: String, enum: ["India", "US"], required: true },
  analyte: { type: String, required: true },
  raw: { type: Number, required: true },        // value as entered
  value: { type: Number, required: true },      // rounded to spec.decimals (half-up)
  method: { type: String, default: "" },
  result: { type: String, enum: ["Pass", "OOS", "OOT"], required: true },
  oot: { type: Boolean, default: false },       // OOT alert flag (>3 SD)
  locked: { type: Boolean, default: false },    // OOS lock until Phase I sign-off
  phase1SignOffId: { type: String, default: null },
  refStandardId: { type: String, default: null },
  unregisteredInjection: { type: Boolean, default: false },
  rev: { type: Number, default: 0 },
}, { timestamps: true });

labResultSchema.methods.canonical = function () {
  return { batchNo: this.batchNo, analyte: this.analyte, value: this.value, result: this.result };
};

export default mongoose.model("PharmaLabResult", labResultSchema);
