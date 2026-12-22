import mongoose from "mongoose";

// Aseptic process simulation validity per filling line.
const mediaFillSchema = new mongoose.Schema({
  line: { type: String, required: true, unique: true },
  lastRunDate: { type: Date, default: null },
  validUntil: { type: Date, required: true },
}, { timestamps: true });

mediaFillSchema.methods.isExpired = function (asOf = new Date()) {
  return new Date(this.validUntil).getTime() < asOf.getTime();
};

export default mongoose.model("PharmaMediaFill", mediaFillSchema);
