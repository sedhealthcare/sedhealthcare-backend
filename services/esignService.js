import bcrypt from "bcryptjs";
import ESignature from "../models/pharma/ESignature.js";
import PharmaUser from "../models/pharma/PharmaUser.js";
import { canonicalHash, EMPTY_SHA256 } from "./hashService.js";

export class ESignError extends Error {
  constructor(message, status = 400, code = "ESIGN") { super(message); this.status = status; this.code = code; }
}

// A SHA-256 of empty content (FIX-01 AUD-9001) can never bind a real record — a
// signature over nothing is meaningless, so it is never a valid signature.
export const isEmptyContentHash = (h) => h === EMPTY_SHA256;

// Sign a record. Requires password re-entry. Enforces no self-approval.
// `record` must expose .canonical() (business projection), ._id, and .authorId/.createdById.
export const sign = async ({ record, recordType, meaning, actor, password }) => {
  if (!password) throw new ESignError("Password is required to sign");
  const user = await PharmaUser.findById(actor.id);
  if (!user) throw new ESignError("Signer not found", 401);
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) throw new ESignError("Password re-entry failed", 401, "ESIGN_PASSWORD");

  const recordId = String(record._id);
  const approvalMeanings = /approv|clearance|release|sign-?off/i;
  if (approvalMeanings.test(meaning)) {
    // Block self-approval: cannot approve a record you authored.
    const author = String(record.authorId || record.createdById || "");
    if (author && author === String(actor.id)) {
      throw new ESignError("Self-approval is not allowed", 403, "SELF_APPROVAL");
    }
    // Block the same user signing the SAME step twice (dual-signature integrity),
    // scoped to this meaning so a later, different step by the same person is allowed.
    const already = await ESignature.findOne({ recordType, recordId, signerId: String(actor.id), meaning, valid: true });
    if (already) throw new ESignError("You have already signed this step", 409, "DUPLICATE_SIGNER");
  }

  const recordHash = canonicalHash(record.canonical());
  if (isEmptyContentHash(recordHash)) {
    throw new ESignError("Cannot sign empty record content", 422, "EMPTY_RECORD_HASH");
  }
  return ESignature.create({
    recordType, recordId, meaning,
    signerId: String(actor.id), signerName: user.name, role: user.role,
    serverTime: new Date(), recordHash, valid: true,
  });
};

// Recompute the canonical hash and invalidate any signature that no longer matches.
export const verifySignatures = async (record, recordType) => {
  const recordId = String(record._id);
  const current = canonicalHash(record.canonical());
  const sigs = await ESignature.find({ recordType, recordId });
  for (const s of sigs) {
    // Matches the live record AND is not an empty-content hash.
    const stillValid = s.recordHash === current && !isEmptyContentHash(s.recordHash);
    if (s.valid !== stillValid) { s.valid = stillValid; await s.save(); }
  }
  return ESignature.find({ recordType, recordId }).sort({ serverTime: 1 });
};

export const listSignatures = (recordType, recordId) =>
  ESignature.find({ recordType, recordId: String(recordId) }).sort({ serverTime: 1 });

// Count distinct valid signers for a given meaning (used for dual line clearance).
export const countValidSigners = async (recordType, recordId, meaningRegex) => {
  const sigs = await ESignature.find({ recordType, recordId: String(recordId), valid: true });
  const signers = new Set(sigs.filter((s) => meaningRegex.test(s.meaning)).map((s) => String(s.signerId)));
  return signers.size;
};
