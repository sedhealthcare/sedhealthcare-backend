import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
  mobile: { type: String, required: true, unique: true },
  name: { type: String, default: "New User" },
  email: { type: String, default: "" },
  age: { type: Number, default: 0 },
  gender: { type: String, default: "" },
  address: { type: String, default: "" },
  bloodGroup: { type: String, default: "" },
}, { timestamps: true });

export default mongoose.model("User", userSchema);