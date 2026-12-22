import mongoose from "mongoose";

const equipmentSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  kind: { type: String, enum: ["balance", "room", "other"], default: "other" },
  calibrationDueDate: { type: Date, default: null }, // balances
  pressurePa: { type: Number, default: null },        // rooms
  status: { type: String, enum: ["ok", "blocked", "overdue"], default: "ok" },
  blockedReason: { type: String, default: "" },
}, { timestamps: true });

equipmentSchema.methods.isCalibrationOverdue = function (asOf = new Date()) {
  return this.kind === "balance" && this.calibrationDueDate &&
    new Date(this.calibrationDueDate).getTime() < asOf.getTime();
};

export default mongoose.model("PharmaEquipment", equipmentSchema);
