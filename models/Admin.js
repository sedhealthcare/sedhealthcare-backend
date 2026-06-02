import mongoose from "mongoose";

const adminSchema = new mongoose.Schema({
  mobile: { type: String, required: true, unique: true },
  name: { type: String, default: "Admin" },
  role: { type: String, default: "admin" },
}, { timestamps: true });

export default mongoose.model("Admin", adminSchema);
