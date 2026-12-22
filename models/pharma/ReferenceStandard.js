import mongoose from "mongoose";

const refStandardSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  expiryDate: { type: Date, required: true },
}, { timestamps: true });

refStandardSchema.methods.isExpired = function (asOf = new Date()) {
  return new Date(this.expiryDate).getTime() < asOf.getTime();
};

export default mongoose.model("PharmaReferenceStandard", refStandardSchema);
