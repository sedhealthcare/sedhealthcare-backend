import ClinicalSite from "../../models/pharma/ClinicalSite.js";
import SafetyEvent, { deadlineFor } from "../../models/pharma/SafetyEvent.js";
import { handler, AppError } from "./_helpers.js";
import { record as audit } from "../../services/auditService.js";

export const listSites = handler(async (req, res) => {
  res.json(await ClinicalSite.find().sort({ createdAt: -1 }));
});

export const createSite = handler(async (req, res) => {
  const b = req.body || {};
  if (!b.name) throw new AppError("name required");
  const site = await ClinicalSite.create({
    name: b.name, protocol: b.protocol || "",
    approvals: { ec: !!b.ec, regulatory: !!b.regulatory }, registryId: b.registryId || "",
  });
  await audit({ entity: "ClinicalSite", entityId: site._id, action: "create", newValue: { name: site.name }, reason: b.reason || "Clinical site created", actor: req.user });
  res.status(201).json(site);
});

export const updateSite = handler(async (req, res) => {
  const site = await ClinicalSite.findById(req.params.id);
  if (!site) throw new AppError("Site not found", 404);
  const b = req.body || {};
  if (b.ec !== undefined) site.approvals.ec = !!b.ec;
  if (b.regulatory !== undefined) site.approvals.regulatory = !!b.regulatory;
  if (b.registryId !== undefined) site.registryId = b.registryId;
  await site.save();
  await audit({ entity: "ClinicalSite", entityId: site._id, action: "update", newValue: { ec: site.approvals.ec, regulatory: site.approvals.regulatory, registryId: site.registryId }, reason: b.reason || "Site updated", actor: req.user });
  res.json(site);
});

// Activate — blocked until approvals + registry id exist.
export const activateSite = handler(async (req, res) => {
  const site = await ClinicalSite.findById(req.params.id);
  if (!site) throw new AppError("Site not found", 404);
  const missing = [];
  if (!site.approvals.ec) missing.push("Ethics Committee approval");
  if (!site.approvals.regulatory) missing.push("Regulatory approval");
  if (!site.registryId) missing.push("Trial registry ID");
  if (missing.length) throw new AppError(`Cannot activate site: missing ${missing.join(", ")}`, 409, "SITE_NOT_READY");
  site.activated = true; await site.save();
  await audit({ entity: "ClinicalSite", entityId: site._id, field: "activated", action: "activate", newValue: true, reason: req.body.reason || "Site activated", actor: req.user });
  res.json(site);
});

export const listEvents = handler(async (req, res) => {
  res.json(await SafetyEvent.find().sort({ onsetAt: -1 }));
});

// Create a safety event with a computed reporting deadline timer.
export const createEvent = handler(async (req, res) => {
  const b = req.body || {};
  if (!b.type || !b.onsetAt) throw new AppError("type and onsetAt required");
  if (!["SAE", "SUSAR"].includes(b.type)) throw new AppError("type must be SAE or SUSAR");
  const onsetAt = new Date(b.onsetAt);
  const market = b.market === "India" ? "India" : "US";
  const deadlineAt = deadlineFor(onsetAt, { type: b.type, fatal: !!b.fatal, market });
  const ev = await SafetyEvent.create({ site: b.site || "", subjectId: b.subjectId || "", market, type: b.type, fatal: !!b.fatal, description: b.description || "", onsetAt, deadlineAt });
  await audit({ entity: "SafetyEvent", entityId: ev._id, action: "create", newValue: { type: ev.type, deadlineAt }, reason: b.reason || "Safety event logged", actor: req.user });
  const daysLeft = Math.ceil((deadlineAt - Date.now()) / 86400000);
  res.status(201).json({ ...ev.toObject(), daysLeft, overdue: daysLeft < 0 });
});

// E2B-style XML export of a safety event.
export const exportEventXml = handler(async (req, res) => {
  const ev = await SafetyEvent.findById(req.params.id);
  if (!ev) throw new AppError("Event not found", 404);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<safetyReport>
  <reportType>${ev.type}</reportType>
  <market>${ev.market || "US"}</market>
  <serious>${ev.fatal ? "fatal" : "serious"}</serious>
  <site>${ev.site}</site>
  <subjectId>${ev.subjectId}</subjectId>
  <onsetDate>${ev.onsetAt.toISOString().slice(0,10)}</onsetDate>
  <reportDeadline>${ev.deadlineAt.toISOString().slice(0,10)}</reportDeadline>
  <description>${(ev.description || "").replace(/[<>&]/g, "")}</description>
</safetyReport>`;
  res.set("Content-Type", "application/xml").send(xml);
});
