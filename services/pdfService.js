import { PDFDocument } from "pdf-lib";
import { md5 as md5hex } from "./hashService.js";

// Inspect a PDF buffer: size, md5, page count, searchable?, locked (encrypted)?
// Searchability is a documented heuristic: a text PDF references /Font resources,
// whereas a scanned/image-only PDF references /Image XObjects and no fonts.
export const inspectPdf = async (buffer) => {
  const sizeBytes = buffer.length;
  const computedMd5 = md5hex(buffer);
  const head = buffer.subarray(0, 5).toString("latin1");
  const isPdf = head === "%PDF-";
  const bytes = buffer.toString("latin1");
  const locked = /\/Encrypt\b/.test(bytes);
  // A PDF with a real text layer references an actual font via /BaseFont.
  // (An empty "/Font <<>>" resource dict is written even for image-only pages,
  // so /Font alone is not a reliable signal — /BaseFont is.)
  const searchable = /\/BaseFont\b/.test(bytes);

  let pageCount = 0;
  try {
    const doc = await PDFDocument.load(buffer, { ignoreEncryption: true, updateMetadata: false });
    pageCount = doc.getPageCount();
  } catch {
    // Fallback: count /Type /Page occurrences.
    pageCount = (bytes.match(/\/Type\s*\/Page[^s]/g) || []).length;
  }
  return { sizeBytes, computedMd5, isPdf, locked, searchable, pageCount };
};
