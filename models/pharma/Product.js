import mongoose from "mongoose";

const productSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true },
  market: { type: String, enum: ["India", "US"], default: "India" },
  isInjection: { type: Boolean, default: false },
  registered: { type: Boolean, default: true },     // registered for its market
  ndmaPpm: { type: Number, default: 0 },            // nitrosamine
  solvent: { type: String, default: "" },
  solventApproved: { type: Boolean, default: true },
  apiCoA: {
    lotNo: { type: String, default: "" },
    retestDate: { type: Date, default: null },
  },
  f2: { type: Number, default: null },              // dissolution similarity factor
  residueLimit: { type: Number, default: null },    // cleaning limit
  residueMeasured: { type: Number, default: null },
  hold: { type: Boolean, default: false },
  holdReason: { type: String, default: "" },
  blocked: { type: Boolean, default: false },
  blockedReason: { type: String, default: "" },
}, { timestamps: true });

export default mongoose.model("PharmaProduct", productSchema);
