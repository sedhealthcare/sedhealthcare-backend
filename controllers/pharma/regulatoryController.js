import RegulatoryDoc from "../../models/pharma/RegulatoryDoc.js";
import { handler, AppError } from "./_helpers.js";
import { record as audit } from "../../services/auditService.js";
import { inspectPdf } from "../../services/pdfService.js";

const MAX_BYTES = () => Number(process.env.REG_MAX_PDF_BYTES || 100 * 1024 * 1024); // 100 MB

export const listDocs = handler(async (req, res) => {
  res.json(await RegulatoryDoc.find().sort({ createdAt: -1 }));
});

// Submit a regulatory document. File-derived checks are computed server-side;
// business metadata (expiry, name, declared md5) comes from the form.
export const submitDoc = handler(async (req, res) => {
  const b = req.body || {};
  if (!b.docType) throw new AppError("docType required");
  if (!req.file || !req.file.buffer || req.file.buffer.length === 0) throw new AppError("File is missing or empty", 400, "MISSING_FILE");

  const info = await inspectPdf(req.file.buffer);
  const reject = (msg, code) => {
    // Record the rejection, then signal 400.
    throw new AppError(msg, 400, code);
  };

  if (!info.isPdf) reject("Uploaded file is not a valid PDF", "NOT_PDF");
  if (info.sizeBytes > MAX_BYTES()) reject(`PDF too large: ${info.sizeBytes} bytes > ${MAX_BYTES()} limit`, "TOO_LARGE");
  if (info.locked) reject("PDF is locked/encrypted — cannot process", "LOCKED_PDF");
  if (!info.searchable) reject("PDF is not searchable (no text layer)", "NOT_SEARCHABLE");

  if (b.md5 && b.md5.toLowerCase() !== info.computedMd5.toLowerCase()) {
    reject(`MD5 mismatch: declared ${b.md5} ≠ computed ${info.computedMd5}`, "BAD_MD5");
  }
  if (b.expectedName && b.nameOnDoc && b.expectedName.trim().toLowerCase() !== b.nameOnDoc.trim().toLowerCase()) {
    reject(`Name mismatch: document says "${b.nameOnDoc}", expected "${b.expectedName}"`, "NAME_MISMATCH");
  }
  const expiry = b.expiryDate ? new Date(b.expiryDate) : null;
  if (expiry && expiry.getTime() < Date.now()) {
    reject(`${b.docType} expired on ${expiry.toISOString().slice(0,10)}`, "EXPIRED");
  }

  // Test-licence routing by risk.
  let route = "";
  if (/test\s*licen|testlicence/i.test(b.docType)) {
    route = b.riskLevel === "high" ? "Full review (Central / CDSCO)" : "Fast-track (State licensing authority)";
  }

  const doc = await RegulatoryDoc.create({
    docType: b.docType, product: b.product || "", fileName: req.file.originalname || "upload.pdf",
    md5: b.md5 || "", computedMd5: info.computedMd5, pageCount: info.pageCount,
    searchable: info.searchable, locked: info.locked, sizeBytes: info.sizeBytes,
    expiryDate: expiry, nameOnDoc: b.nameOnDoc || "", expectedName: b.expectedName || "",
    riskLevel: b.riskLevel === "high" ? "high" : "low", route, status: "Accepted",
  });
  await audit({ entity: "RegulatoryDoc", entityId: doc._id, action: "submit", newValue: { docType: doc.docType, route }, reason: b.reason || "Regulatory document accepted", actor: req.user });
  res.status(201).json({ ...doc.toObject(), accepted: true, route });
});
