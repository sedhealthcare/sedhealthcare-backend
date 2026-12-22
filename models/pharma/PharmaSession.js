import mongoose from "mongoose";

// Server-side session for idle-timeout enforcement.
const sessionSchema = new mongoose.Schema({
  jti: { type: String, required: true, unique: true },
  userId: { type: String, required: true },
  lastActivityAt: { type: Date, required: true },
  revoked: { type: Boolean, default: false },
}, { timestamps: true });

export default mongoose.model("PharmaSession", sessionSchema);
