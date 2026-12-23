// Generates the FIX-03 synthetic fixtures (the matrix/CSV referenced them but the
// files were missing). All synthetic. Run: node seed/makeFixtures.js
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { PDFDocument, StandardFonts } from "pdf-lib";
import crypto from "crypto";

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures");
fs.mkdirSync(dir, { recursive: true });
const sha256 = (s) => crypto.createHash("sha256").update(s).digest("hex");

// 1) searchable PDF (has a text layer / fonts)
const searchable = async () => {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([400, 300]);
  page.drawText("Certificate of Pharmaceutical Product (CoPP)", { x: 30, y: 250, size: 12, font });
  page.drawText("Product: Paracetamol Tablets IP 500mg", { x: 30, y: 220, size: 10, font });
  page.drawText("Synthetic test document - SedHealthcare Pharma", { x: 30, y: 190, size: 10, font });
  fs.writeFileSync(path.join(dir, "copp_searchable.pdf"), await doc.save({ useObjectStreams: false }));
};

// 2) non-searchable PDF (image only, no fonts)
const nonSearchable = async () => {
  const doc = await PDFDocument.create();
  // 1x1 red PNG
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64");
  const img = await doc.embedPng(png);
  const page = doc.addPage([400, 300]);
  page.drawImage(img, { x: 0, y: 0, width: 400, height: 300 });
  fs.writeFileSync(path.join(dir, "scan_nonsearchable.pdf"), await doc.save({ useObjectStreams: false }));
};

// 3) locked PDF — minimal PDF carrying an /Encrypt dictionary
const locked = () => {
  const pdf = `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj
5 0 obj<</Filter/Standard/V 1/R 2/O(xxxxxxxxxxxxxxxx)/U(yyyyyyyyyyyyyyyy)/P -44>>endobj
trailer<</Root 1 0 R/Encrypt 5 0 R>>
%%EOF`;
  fs.writeFileSync(path.join(dir, "locked.pdf"), pdf, "latin1");
};

// 4) instrument CSV with embedded checksum (valid) + tampered copy
const instrumentFiles = () => {
  const content = ["sample,analyte,value", "S1,Assay,99.4", "S2,Assay,100.1", "S3,Assay,98.7"].join("\n");
  const good = `#CHECKSUM:${sha256(content)}\n${content}`;
  fs.writeFileSync(path.join(dir, "instrument_good.csv"), good);
  // tamper a value AFTER the checksum was computed
  const tamperedContent = content.replace("99.4", "77.4");
  const tampered = `#CHECKSUM:${sha256(content)}\n${tamperedContent}`;
  fs.writeFileSync(path.join(dir, "instrument_tampered.csv"), tampered);

  const xmlContent = `<data><record sample="S1" analyte="Assay" value="99.4"/><record sample="S2" analyte="Assay" value="100.1"/></data>`;
  // The importer strips the <checksum> element and hashes the remaining text (trimmed),
  // i.e. `<instrument>${xmlContent}</instrument>`. Declare the checksum over exactly that.
  const covered = `<instrument>${xmlContent}</instrument>`;
  const xml = `<instrument><checksum>${sha256(covered)}</checksum>${xmlContent}</instrument>`;
  fs.writeFileSync(path.join(dir, "instrument_good.xml"), xml);
};

const run = async () => {
  await searchable();
  await nonSearchable();
  locked();
  instrumentFiles();
  console.log("✅ FIX-03 fixtures written to", dir);
  console.log(fs.readdirSync(dir).join(", "));
};
run();
