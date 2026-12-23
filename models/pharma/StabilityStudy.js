import mongoose from "mongoose";

const testSchema = new mongoose.Schema({ name: String, done: { type: Boolean, default: false } }, { _id: false });
const timepointSchema = new mongoose.Schema({
  month: { type: Number, required: true },
  pulled: { type: Boolean, default: false },
  closed: { type: Boolean, default: false },
  tests: { type: [testSchema], default: [] },
}, { _id: false });

const stabilitySchema = new mongoose.Schema({
  product: { type: String, required: true },
  batchNo: { type: String, default: "" },
  market: { type: String, enum: ["India", "US"], required: true },
  condition: { type: String, required: true }, // "30C/75%RH" (India) or "25C/60%RH" (US)
  timepoints: { type: [timepointSchema], default: [] },
}, { timestamps: true });

export const conditionForMarket = (market) => (market === "India" ? "30C/75%RH" : "25C/60%RH");
export const DEFAULT_PULL_MONTHS = [0, 3, 6, 9, 12, 18, 24];

export default mongoose.model("PharmaStabilityStudy", stabilitySchema);
