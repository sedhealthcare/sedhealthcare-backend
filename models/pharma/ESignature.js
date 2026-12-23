import mongoose from "mongoose";

const esignSchema = new mongoose.Schema({
  recordType: { type: String, required: true },   // "Batch", "LabResult", ...
  recordId: { type: String, required: true },
  meaning: { type: String, required: true },       // "Line clearance", "Approved", "Phase I sign-off"
  signerId: { type: String, required: true },
  signerName: { type: String, required: true },
  role: { type: String, default: "" },
  serverTime: { type: Date, required: true },
  recordHash: { type: String, required: true },    // SHA-256 of canonical record at signing
  valid: { type: Boolean, default: true },         // set false when later changes invalidate it
}, { timestamps: false });

esignSchema.index({ recordType: 1, recordId: 1 });

export default mongoose.model("PharmaESignature", esignSchema);
