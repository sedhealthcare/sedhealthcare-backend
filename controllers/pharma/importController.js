import ImportFile from "../../models/pharma/ImportFile.js";
import { handler, AppError } from "./_helpers.js";
import { record as audit } from "../../services/auditService.js";
import { sha256 } from "../../services/hashService.js";

export const listImports = handler(async (req, res) => {
  res.json(await ImportFile.find().sort({ createdAt: -1 }));
});

// Extract the declared checksum + the data portion it is meant to cover.
// CSV: a leading line "#CHECKSUM:<hex>". XML: a <checksum>..</checksum> element.
const parseInstrumentFile = (text, kind) => {
  if (kind === "csv") {
    const lines = text.split(/\r?\n/);
    const m = /^#\s*CHECKSUM\s*:\s*([0-9a-fA-F]+)/.exec(lines[0] || "");
    const declared = m ? m[1] : null;
    const content = (m ? lines.slice(1) : lines).join("\n");
    const rows = content.split(/\r?\n/).filter((l) => l.trim()).length - 1; // minus header
    return { declared, content, rows: Math.max(0, rows) };
  }
  // xml
  const m = /<checksum>\s*([0-9a-fA-F]+)\s*<\/checksum>/i.exec(text);
  const declared = m ? m[1] : null;
  const content = text.replace(/<checksum>[\s\S]*?<\/checksum>/i, "").trim();
  const rows = (content.match(/<record\b/gi) || []).length;
  return { declared, content, rows };
};

export const importFile = handler(async (req, res) => {
  const b = req.body || {};
  if (!req.file || !req.file.buffer || req.file.buffer.length === 0) throw new AppError("File is missing or empty", 400, "MISSING_FILE");
  const kind = (b.kind || (req.file.originalname || "").split(".").pop() || "").toLowerCase();
  if (!["csv", "xml"].includes(kind)) throw new AppError("kind must be csv or xml", 400);

  const text = req.file.buffer.toString("utf8");
  const { declared, content, rows } = parseInstrumentFile(text, kind);
  const declaredChecksum = b.checksum || declared;
  if (!declaredChecksum) throw new AppError("No checksum declared (form field 'checksum' or embedded)", 400, "NO_CHECKSUM");

  const computed = sha256(Buffer.from(content, "utf8"));
  const ok = computed.toLowerCase() === declaredChecksum.toLowerCase();
  const status = ok ? "Accepted" : "Quarantined";

  const doc = await ImportFile.create({
    instrument: b.instrument || "", fileName: req.file.originalname || `file.${kind}`,
    kind, checksum: declaredChecksum, computedChecksum: computed, rows, status,
    note: ok ? "Checksum verified" : "Checksum mismatch — file may be tampered",
  });
  await audit({ entity: "ImportFile", entityId: doc._id, action: "import", newValue: { status, rows }, reason: b.reason || `Instrument ${kind} import`, actor: req.user });
  res.status(ok ? 201 : 202).json({ ...doc.toObject(), accepted: ok, quarantined: !ok });
});
