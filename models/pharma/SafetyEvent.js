import mongoose from "mongoose";

const safetyEventSchema = new mongoose.Schema({
  site: { type: String, default: "" },
  subjectId: { type: String, default: "" },
  market: { type: String, enum: ["India", "US"], default: "US" },
  type: { type: String, enum: ["SAE", "SUSAR"], required: true },
  fatal: { type: Boolean, default: false },
  description: { type: String, default: "" },
  onsetAt: { type: Date, required: true },
  deadlineAt: { type: Date, required: true },  // computed from onset + rule
  reportedAt: { type: Date, default: null },
}, { timestamps: true });

// Reporting-deadline rule by market:
//   India: SAE reported within 14 days.
//   US (default): SUSAR fatal/life-threatening within 7 days; other SUSAR/SAE within 15 days.
export const deadlineFor = (onsetAt, { type, fatal, market = "US" } = {}) => {
  const days = market === "India" ? 14 : (type === "SUSAR" && fatal ? 7 : 15);
  return new Date(new Date(onsetAt).getTime() + days * 24 * 60 * 60 * 1000);
};

export default mongoose.model("PharmaSafetyEvent", safetyEventSchema);
