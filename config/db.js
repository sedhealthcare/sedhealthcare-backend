import mongoose from "mongoose";
import { ensureLocalMongo } from "./localMongo.js";

export const connectDB = async () => {
  try {
    const uri = await ensureLocalMongo();
    await mongoose.connect(uri || process.env.MONGO_URI);
    console.log("✅ MongoDB connected");
  } catch (err) {
    console.error("❌ DB Error:", err.message);
    process.exit(1);
  }
};