import mongoose from "mongoose";

export const PHARMA_ROLES = ["Analyst", "QA", "Production", "Regulatory", "Admin"];

const pharmaUserSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true, lowercase: true, trim: true },
  name: { type: String, required: true },
  email: { type: String, default: "" },
  role: { type: String, enum: PHARMA_ROLES, required: true },
  passwordHash: { type: String, required: true },
  failedLogins: { type: Number, default: 0 },
  locked: { type: Boolean, default: false },
  lockedReason: { type: String, default: "" },
  active: { type: Boolean, default: true },
}, { timestamps: true });

pharmaUserSchema.methods.safe = function () {
  return { id: this._id, username: this.username, name: this.name, email: this.email,
    role: this.role, locked: this.locked, active: this.active };
};

export default mongoose.model("PharmaUser", pharmaUserSchema);
