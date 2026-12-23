import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "path";
import { fileURLToPath } from "url";
import { setup, teardown, api, loginAs } from "./helpers.js";

before(setup);
after(teardown);

const H = (t) => ({ Authorization: `Bearer ${t}` });
const FX = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "seed", "fixtures");
const good = path.join(FX, "copp_searchable.pdf");
const scan = path.join(FX, "scan_nonsearchable.pdf");
const locked = path.join(FX, "locked.pdf");

test("valid searchable CoPP is accepted", async () => {
  const reg = await loginAs("reg1");
  const res = await api().post("/api/pharma/regulatory/docs").set(H(reg))
    .field("docType", "CoPP").field("reason", "submit copp").field("expiryDate", "2027-12-01").attach("file", good);
  assert.equal(res.status, 201);
  assert.equal(res.body.accepted, true);
});

test("missing file is rejected", async () => {
  const reg = await loginAs("reg1");
  const res = await api().post("/api/pharma/regulatory/docs").set(H(reg)).field("docType", "CoPP").field("reason", "no file");
  assert.equal(res.status, 400);
  assert.equal(res.body.code, "MISSING_FILE");
});

test("non-searchable PDF is rejected", async () => {
  const reg = await loginAs("reg1");
  const res = await api().post("/api/pharma/regulatory/docs").set(H(reg)).field("docType", "CoPP").field("reason", "scan").attach("file", scan);
  assert.equal(res.status, 400);
  assert.equal(res.body.code, "NOT_SEARCHABLE");
});

test("locked/encrypted PDF is rejected", async () => {
  const reg = await loginAs("reg1");
  const res = await api().post("/api/pharma/regulatory/docs").set(H(reg)).field("docType", "CoPP").field("reason", "locked").attach("file", locked);
  assert.equal(res.status, 400);
  assert.equal(res.body.code, "LOCKED_PDF");
});

test("bad MD5 is rejected", async () => {
  const reg = await loginAs("reg1");
  const res = await api().post("/api/pharma/regulatory/docs").set(H(reg)).field("docType", "CoPP").field("md5", "deadbeef").field("reason", "bad md5").attach("file", good);
  assert.equal(res.status, 400);
  assert.equal(res.body.code, "BAD_MD5");
});

test("expired CoPP is rejected", async () => {
  const reg = await loginAs("reg1");
  const res = await api().post("/api/pharma/regulatory/docs").set(H(reg)).field("docType", "CoPP").field("expiryDate", "2020-01-01").field("reason", "expired").attach("file", good);
  assert.equal(res.status, 400);
  assert.equal(res.body.code, "EXPIRED");
});

test("name mismatch is rejected", async () => {
  const reg = await loginAs("reg1");
  const res = await api().post("/api/pharma/regulatory/docs").set(H(reg)).field("docType", "CoPP").field("nameOnDoc", "Paracetamol").field("expectedName", "Metformin").field("reason", "mismatch").attach("file", good);
  assert.equal(res.status, 400);
  assert.equal(res.body.code, "NAME_MISMATCH");
});

test("oversize PDF is rejected (threshold boundary via env)", async () => {
  const reg = await loginAs("reg1");
  process.env.REG_MAX_PDF_BYTES = "100"; // shrink the 100MB limit so the small fixture exceeds it
  const res = await api().post("/api/pharma/regulatory/docs").set(H(reg)).field("docType", "CoPP").field("reason", "too large").attach("file", good);
  process.env.REG_MAX_PDF_BYTES = String(100 * 1024 * 1024);
  assert.equal(res.status, 400);
  assert.equal(res.body.code, "TOO_LARGE");
});

// Matrix TC-020: low-risk test licence = instant prior-intimation acknowledgement;
// high-risk (biological/cytotoxic) = 45-working-day CDSCO review.
test("low-risk test licence is acknowledged instantly (prior intimation)", async () => {
  const reg = await loginAs("reg1");
  const low = await api().post("/api/pharma/regulatory/docs").set(H(reg))
    .field("docType", "TestLicence").field("riskLevel", "low").field("reason", "low risk").attach("file", good);
  assert.equal(low.status, 201);
  assert.match(low.body.route, /prior-intimation acknowledged instantly/i);
  assert.ok(low.body.acknowledgedAt, "has instant acknowledgement timestamp");
  assert.equal(low.body.reviewWorkingDays, null);
});

test("high-risk test licence (explicit) ⇒ 45-working-day CDSCO review", async () => {
  const reg = await loginAs("reg1");
  const high = await api().post("/api/pharma/regulatory/docs").set(H(reg))
    .field("docType", "TestLicence").field("riskLevel", "high").field("reason", "high risk").attach("file", good);
  assert.equal(high.status, 201);
  assert.match(high.body.route, /45 working-day CDSCO review/i);
  assert.equal(high.body.reviewWorkingDays, 45);
  assert.ok(high.body.cdscoReviewDueDate, "has a CDSCO review due date");
});

test("biological/cytotoxic test licence is classified high-risk even without riskLevel", async () => {
  const reg = await loginAs("reg1");
  const bio = await api().post("/api/pharma/regulatory/docs").set(H(reg))
    .field("docType", "TestLicence").field("riskCategory", "biological").field("reason", "bio product").attach("file", good);
  assert.equal(bio.body.reviewWorkingDays, 45);
  assert.match(bio.body.route, /45 working-day CDSCO review/i);
  const cyto = await api().post("/api/pharma/regulatory/docs").set(H(reg))
    .field("docType", "TestLicence").field("riskCategory", "cytotoxic").field("reason", "cyto product").attach("file", good);
  assert.equal(cyto.body.reviewWorkingDays, 45);
});
