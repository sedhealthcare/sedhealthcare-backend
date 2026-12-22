import Deviation from "../models/pharma/Deviation.js";
import CAPA from "../models/pharma/CAPA.js";
import LabResult from "../models/pharma/LabResult.js";

// Returns an array of human-readable blockers preventing release of a batch.
export const releaseBlockers = async (batch) => {
  const blockers = [];

  // Domain 5: open Critical/Major deviation blocks release.
  const openSevDev = await Deviation.find({
    batchNo: batch.batchNo, status: "Open", severity: { $in: ["Critical", "Major"] },
  });
  for (const d of openSevDev) blockers.push(`Open ${d.severity} deviation ${d.number}`);

  // Domain 5: any open CAPA blocks release.
  const openCapa = await CAPA.find({ batchNo: batch.batchNo, status: "Open" });
  for (const c of openCapa) blockers.push(`Open CAPA ${c.number}`);

  // Domain 4: yield out of range opens an investigation + blocks release.
  if (batch.yieldPercent != null && (batch.yieldPercent < 97.0 || batch.yieldPercent > 101.0)) {
    blockers.push(`Yield ${batch.yieldPercent}% out of 97.0–101.0 (investigation ${batch.investigationId || "open"})`);
  }

  // Domain 6: OOS lab result locked (not yet Phase I signed) blocks release.
  const oosLocked = await LabResult.find({ batchNo: batch.batchNo, locked: true });
  for (const r of oosLocked) blockers.push(`OOS result for ${r.analyte} locked pending Phase I sign-off`);

  // Domain 9: sterile batch gates.
  if (batch.type === "sterile") {
    if (batch.sterilityResult !== "Pass") blockers.push("Sterility test not Pass");
    if (batch.lalResult !== "Pass") blockers.push("LAL (endotoxin) test not Pass");
    if (batch.ccitResult !== "Pass") blockers.push("CCIT (container closure integrity) test not Pass");
    if (!batch.lotReleaseCert) blockers.push("Lot release certificate missing");
    const excursion = (batch.coldChainExcursions || []).find((e) => e.tempC > 8 && e.durationHrs > 2);
    if (excursion) blockers.push(`Cold-chain excursion ${excursion.tempC}°C for ${excursion.durationHrs}h (>8°C over 2h) → quarantine`);
  }

  return blockers;
};
