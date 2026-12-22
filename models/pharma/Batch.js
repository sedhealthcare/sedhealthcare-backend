import mongoose from "mongoose";

const excursionSchema = new mongoose.Schema({
  tempC: Number, durationHrs: Number, at: Date,
}, { _id: false });

const batchSchema = new mongoose.Schema({
  batchNo: { type: String, required: true, unique: true },
  product: { type: String, required: true },
  market: { type: String, enum: ["India", "US"], default: "India" },
  type: { type: String, enum: ["oral", "sterile"], default: "oral" },
  status: { type: String, enum: ["Created", "InProcess", "Quarantine", "UnderInvestigation", "Released", "Rejected"], default: "Created" },
  rev: { type: Number, default: 0 }, // optimistic concurrency

  createdById: { type: String, default: "" },
  createdByRole: { type: String, default: "" },

  // eBMR stages
  lineClearanceDone: { type: Boolean, default: false },
  granulationStarted: { type: Boolean, default: false },
  yieldPercent: { type: Number, default: null },
  investigationId: { type: String, default: null },

  // Sterile / biologics
  mediaFillValidUntil: { type: Date, default: null },
  fillingStarted: { type: Boolean, default: false },
  sterilityResult: { type: String, enum: ["Pass", "Fail", "Pending"], default: "Pending" },
  lalResult: { type: String, enum: ["Pass", "Fail", "Pending"], default: "Pending" },
  ccitResult: { type: String, enum: ["Pass", "Fail", "Pending"], default: "Pending" },
  coldChainExcursions: { type: [excursionSchema], default: [] },
  lotReleaseCert: { type: String, default: "" },
  genealogy: { type: [String], default: [] }, // parent lot / component ids

  weighingEquipmentId: { type: String, default: null }, // balance used (domain 7)

  released: { type: Boolean, default: false },
  releasedAt: { type: Date, default: null },
}, { timestamps: true });

// Business projection hashed by e-signatures. Deliberately covers the *data* a
// signature attests to (identity, yield, sterile test outcomes) — NOT workflow
// flags like lineClearanceDone/granulationStarted/status, which change as a normal
// part of the signed workflow and must not self-invalidate the signatures.
batchSchema.methods.canonical = function () {
  return {
    batchNo: this.batchNo, product: this.product, market: this.market, type: this.type,
    yieldPercent: this.yieldPercent,
    sterilityResult: this.sterilityResult, lalResult: this.lalResult, ccitResult: this.ccitResult,
  };
};

export default mongoose.model("PharmaBatch", batchSchema);
