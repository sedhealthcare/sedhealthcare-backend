import StabilityStudy, { conditionForMarket, DEFAULT_PULL_MONTHS } from "../../models/pharma/StabilityStudy.js";
import { handler, AppError } from "./_helpers.js";
import { record as audit } from "../../services/auditService.js";

const DEFAULT_TESTS = ["Assay", "Dissolution", "Related Substances", "Water Content"];

export const listStudies = handler(async (req, res) => {
  res.json(await StabilityStudy.find().sort({ createdAt: -1 }));
});

export const createStudy = handler(async (req, res) => {
  const { product, batchNo, market, tests, reason } = req.body || {};
  if (!product || !market) throw new AppError("product and market required");
  const condition = conditionForMarket(market); // India 30/75, US 25/60
  const testNames = Array.isArray(tests) && tests.length ? tests : DEFAULT_TESTS;
  const timepoints = DEFAULT_PULL_MONTHS.map((month) => ({ month, pulled: false, closed: false, tests: testNames.map((name) => ({ name, done: false })) }));
  const study = await StabilityStudy.create({ product, batchNo: batchNo || "", market, condition, timepoints });
  await audit({ entity: "StabilityStudy", entityId: study._id, action: "create", newValue: { product, market, condition }, reason: reason || "Stability study created", actor: req.user });
  res.status(201).json(study);
});

// Mark a test done within a timepoint.
export const recordTest = handler(async (req, res) => {
  const { month, testName, done, reason } = req.body || {};
  const study = await StabilityStudy.findById(req.params.id);
  if (!study) throw new AppError("Study not found", 404);
  const tp = study.timepoints.find((t) => t.month === Number(month));
  if (!tp) throw new AppError(`No timepoint for month ${month}`, 404);
  if (tp.closed) throw new AppError(`Timepoint M${month} is closed`, 409);
  const test = tp.tests.find((t) => t.name === testName);
  if (!test) throw new AppError(`No test ${testName} in timepoint`, 404);
  test.done = done !== false; tp.pulled = true;
  await study.save();
  await audit({ entity: "StabilityStudy", entityId: study._id, field: `M${month}/${testName}`, action: "record", newValue: { done: test.done }, reason: reason || "Stability test recorded", actor: req.user });
  res.json(study);
});

// Close a timepoint — blocked if any test missing.
export const closeTimepoint = handler(async (req, res) => {
  const { month, reason } = req.body || {};
  const study = await StabilityStudy.findById(req.params.id);
  if (!study) throw new AppError("Study not found", 404);
  const tp = study.timepoints.find((t) => t.month === Number(month));
  if (!tp) throw new AppError(`No timepoint for month ${month}`, 404);
  const missing = tp.tests.filter((t) => !t.done).map((t) => t.name);
  if (missing.length) throw new AppError(`Cannot close M${month}: missing tests — ${missing.join(", ")}`, 409, "MISSING_TESTS");
  tp.closed = true;
  await study.save();
  await audit({ entity: "StabilityStudy", entityId: study._id, field: `M${month}`, action: "close", newValue: { closed: true }, reason: reason || "Timepoint closed", actor: req.user });
  res.json(study);
});
