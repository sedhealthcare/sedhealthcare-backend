import mongoose from "mongoose";

// Immutable, append-only audit trail (21 CFR Part 11 style).
const auditSchema = new mongoose.Schema({
  entity: { type: String, required: true },     // e.g. "Batch"
  entityId: { type: String, required: true },   // business id or _id
  field: { type: String, default: "" },         // optional field name
  action: { type: String, required: true },     // create | update | sign | release | ...
  oldValue: { type: mongoose.Schema.Types.Mixed, default: null },
  newValue: { type: mongoose.Schema.Types.Mixed, default: null },
  reason: { type: String, required: true },
  userId: { type: String, default: "" },
  userName: { type: String, default: "" },
  role: { type: String, default: "" },
  serverTime: { type: Date, required: true },   // SERVER time only
}, { timestamps: false });

// Immutability: block every mutation/deletion path, even for Admin.
// (Mongoose 9 uses async/throw-style middleware — no `next` callback.)
const blockMutation = function () {
  throw new Error("Audit entries are immutable and cannot be edited or deleted");
};
["findOneAndUpdate", "updateOne", "updateMany", "replaceOne",
 "findOneAndDelete", "findOneAndRemove", "deleteOne", "deleteMany"].forEach((op) => {
  auditSchema.pre(op, blockMutation);
});
auditSchema.pre("save", function () {
  if (!this.isNew) throw new Error("Audit entries are immutable");
});

export default mongoose.model("PharmaAuditLog", auditSchema);
