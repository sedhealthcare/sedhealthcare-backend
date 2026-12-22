import mongoose from "mongoose";

const safetyEventSchema = new mongoose.Schema({
  site: { type: String, default: "" },
  subjectId: { type: String, default: "" },
  type: { type: String, enum: ["SAE", "SUSAR"], required: true },
  fatal: { type: Boolean, default: false },
  description: { type: String, default: "" },
  onsetAt: { type: Date, required: true },
  deadlineAt: { type: Date, required: true },  // computed from onset + rule
  reportedAt: { type: Date, default: null },
}, { timestamps: true });

// SUSAR fatal/life-threatening: 7 days; other SUSAR/SAE: 15 days.
export const deadlineFor = (onsetAt, { type, fatal }) => {
  const days = type === "SUSAR" && fatal ? 7 : 15;
  return new Date(new Date(onsetAt).getTime() + days * 24 * 60 * 60 * 1000);
};

export default mongoose.model("PharmaSafetyEvent", safetyEventSchema);
