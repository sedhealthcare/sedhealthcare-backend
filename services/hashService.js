import crypto from "crypto";

// Stable stringify: sort object keys recursively so the hash is order-independent.
const stable = (v) => {
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (v && typeof v === "object") {
    return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(",")}}`;
  }
  return JSON.stringify(v === undefined ? null : v);
};

export const sha256 = (buf) =>
  crypto.createHash("sha256").update(buf ?? Buffer.alloc(0)).digest("hex");

export const md5 = (buf) =>
  crypto.createHash("md5").update(buf ?? Buffer.alloc(0)).digest("hex");

// Canonical hash over the business-relevant projection of a record.
export const canonicalHash = (projection) => sha256(Buffer.from(stable(projection), "utf8"));

// SHA-256 of empty content — used by FIX-01 AUD-9001.
export const EMPTY_SHA256 = sha256(Buffer.alloc(0)); // e3b0c442...852b855
