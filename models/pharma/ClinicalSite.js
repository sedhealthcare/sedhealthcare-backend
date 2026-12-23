import mongoose from "mongoose";

const clinicalSiteSchema = new mongoose.Schema({
  name: { type: String, required: true },
  protocol: { type: String, default: "" },
  approvals: {
    ec: { type: Boolean, default: false },         // ethics committee
    regulatory: { type: Boolean, default: false }, // regulatory authority
  },
  registryId: { type: String, default: "" },       // CTRI / ClinicalTrials.gov id
  activated: { type: Boolean, default: false },
}, { timestamps: true });

export default mongoose.model("PharmaClinicalSite", clinicalSiteSchema);
