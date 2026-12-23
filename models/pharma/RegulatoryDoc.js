import mongoose from "mongoose";

const regulatoryDocSchema = new mongoose.Schema({
  docType: { type: String, required: true }, // "CoPP", "TestLicence", ...
  product: { type: String, default: "" },
  fileName: { type: String, default: "" },
  md5: { type: String, default: "" },          // client-declared
  computedMd5: { type: String, default: "" },  // server-computed
  pageCount: { type: Number, default: 0 },
  searchable: { type: Boolean, default: false },
  locked: { type: Boolean, default: false },   // password-protected PDF
  sizeBytes: { type: Number, default: 0 },
  expiryDate: { type: Date, default: null },
  nameOnDoc: { type: String, default: "" },
  expectedName: { type: String, default: "" },
  riskLevel: { type: String, enum: ["low", "high"], default: "low" }, // for test licences
  route: { type: String, default: "" },
  status: { type: String, enum: ["Accepted", "Rejected"], default: "Accepted" },
  rejectReason: { type: String, default: "" },
}, { timestamps: true });

export default mongoose.model("PharmaRegulatoryDoc", regulatoryDocSchema);
