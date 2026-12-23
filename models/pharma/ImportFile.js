import mongoose from "mongoose";

const importFileSchema = new mongoose.Schema({
  instrument: { type: String, default: "" },
  fileName: { type: String, default: "" },
  kind: { type: String, enum: ["csv", "xml"], required: true },
  checksum: { type: String, default: "" },         // declared (e.g. in sidecar / header)
  computedChecksum: { type: String, default: "" },  // server-computed sha256
  rows: { type: Number, default: 0 },
  status: { type: String, enum: ["Accepted", "Quarantined"], required: true },
  note: { type: String, default: "" },
}, { timestamps: true });

export default mongoose.model("PharmaImportFile", importFileSchema);
