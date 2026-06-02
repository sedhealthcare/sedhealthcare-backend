import mongoose from "mongoose";

const counterSchema = new mongoose.Schema({
  name: { type: String, unique: true },
  value: { type: Number, default: 1000 },
});

const Counter = mongoose.model("Counter", counterSchema);

export const getNextId = async (name, prefix) => {
  const counter = await Counter.findOneAndUpdate(
    { name }, { $inc: { value: 1 } }, { new: true, upsert: true }
  );
  return `${prefix}${counter.value}`;
};

export default Counter;
