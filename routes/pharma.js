import express from "express";
import multer from "multer";
import { pharmaProtect, requireRole } from "../middleware/pharmaAuth.js";

import * as auth from "../controllers/pharma/authController.js";
import * as admin from "../controllers/pharma/adminController.js";
import * as audit from "../controllers/pharma/auditController.js";
import * as batch from "../controllers/pharma/batchController.js";
import * as dev from "../controllers/pharma/deviationController.js";
import * as capa from "../controllers/pharma/capaController.js";
import * as lab from "../controllers/pharma/labController.js";
import * as equip from "../controllers/pharma/equipmentController.js";
import * as product from "../controllers/pharma/productController.js";
import * as stab from "../controllers/pharma/stabilityController.js";
import * as pack from "../controllers/pharma/packagingController.js";
import * as clin from "../controllers/pharma/clinicalController.js";
import * as reg from "../controllers/pharma/regulatoryController.js";
import * as imp from "../controllers/pharma/importController.js";
import * as master from "../controllers/pharma/masterDataController.js";

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 150 * 1024 * 1024 } });
const router = express.Router();

// ---- Auth (public login) ----
router.post("/auth/login", auth.login);
router.get("/auth/me", pharmaProtect, auth.me);
router.post("/auth/logout", pharmaProtect, auth.logout);

// everything below requires a pharma session
router.use(pharmaProtect);

// Enforce the audit reason rule BEFORE any mutation: if a reason is supplied on a
// write, it must be >= 5 non-blank chars. (Blank/short reason ⇒ 400, nothing changes.)
// Multipart routes parse their body later, so this only sees JSON bodies — their
// reason is still validated by auditService when the entry is written.
router.use((req, res, next) => {
  if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method) &&
      req.body && Object.prototype.hasOwnProperty.call(req.body, "reason")) {
    const r = (req.body.reason ?? "").toString().trim();
    if (r.length < 5) return res.status(400).json({ message: "A reason of at least 5 characters is required", code: "AUDIT_REASON" });
  }
  next();
});

// ---- Admin / user management (domain 1) ----
router.get("/admin/users", requireRole("Admin"), admin.listUsers);
router.post("/admin/users", requireRole("Admin"), admin.createUser);
router.post("/admin/users/:id/unlock", requireRole("Admin"), admin.unlockUser);
router.post("/admin/users/:id/activate", requireRole("Admin"), admin.setActive(true));
router.post("/admin/users/:id/deactivate", requireRole("Admin"), admin.setActive(false));
router.post("/admin/users/:id/reset-password", requireRole("Admin"), admin.resetPassword);

// ---- Audit trail (domain 2) ----
router.get("/audit", audit.listAudit);
router.post("/audit", audit.addAudit);
router.put("/audit/:id", audit.refuseEditAudit);     // always 403 (immutable)
router.delete("/audit/:id", audit.refuseDeleteAudit); // always 403 (immutable)

// ---- Batches / eBMR + sterile (domains 3,4,9) ----
router.get("/batches", batch.listBatches);
router.get("/batches/:id", batch.getBatch);
router.get("/batches/:id/genealogy", batch.genealogy);
router.get("/batches/:id/signatures", batch.listSigs);
router.post("/batches", requireRole("Production", "Admin"), batch.createBatch);
router.post("/batches/:id/line-clearance", requireRole("Production", "QA", "Admin"), batch.signLineClearance);
router.post("/batches/:id/granulation", requireRole("Production", "Admin"), batch.startGranulation);
router.post("/batches/:id/yield", requireRole("Production", "Analyst", "Admin"), batch.setYield);
router.post("/batches/:id/sterile", requireRole("Production", "QA", "Admin"), batch.updateSterile);
router.post("/batches/:id/filling", requireRole("Production", "Admin"), batch.startFilling);
router.post("/batches/:id/release", requireRole("QA", "Admin"), batch.releaseBatch); // QA only

// ---- Deviations & CAPA (domain 5) ----
router.get("/deviations", dev.listDeviations);
router.post("/deviations", requireRole("Analyst", "Production", "QA", "Admin"), dev.createDeviation);
router.post("/deviations/:id/close", requireRole("QA", "Admin"), dev.closeDeviation);
router.get("/capa", capa.listCapa);
router.post("/capa", requireRole("Analyst", "Production", "QA", "Admin"), capa.createCapa);
router.post("/capa/:id/close", requireRole("QA", "Admin"), capa.closeCapa);

// ---- Master data (Admin/QA-managed): reference standards & media fills ----
router.get("/lab/reference-standards", master.listRefStandards);
router.post("/lab/reference-standards", requireRole("QA", "Admin"), master.createRefStandard);
router.put("/lab/reference-standards/:id", requireRole("QA", "Admin"), master.updateRefStandard);
router.get("/media-fills", master.listMediaFills);
router.post("/media-fills", requireRole("QA", "Production", "Admin"), master.createMediaFill);
router.put("/media-fills/:id", requireRole("QA", "Production", "Admin"), master.updateMediaFill);

// ---- Lab (domain 6) ----
router.get("/lab/specs", lab.listSpecs);
router.post("/lab/specs", requireRole("QA", "Analyst", "Admin"), lab.createSpec);
router.get("/lab/results", lab.listResults);
router.post("/lab/results", requireRole("Analyst", "Admin"), lab.enterResult);
router.post("/lab/results/:id/phase1", requireRole("QA", "Admin"), lab.phase1SignOff); // QA sign-off

// ---- Equipment (domain 7) ----
router.get("/equipment", equip.listEquipment);
router.post("/equipment", requireRole("Production", "Admin"), equip.createEquipment);
router.post("/equipment/:id/use", requireRole("Production", "Analyst", "Admin"), equip.useBalance);
router.post("/equipment/:id/pressure", requireRole("Production", "Admin"), equip.recordPressure);

// ---- Products (domain 8) ----
router.get("/products", product.listProducts);
router.get("/products/:id", product.getProduct);
router.post("/products", requireRole("Analyst", "QA", "Admin"), product.upsertProduct);
router.post("/products/f2", requireRole("Analyst", "QA", "Admin"), product.checkF2);
router.post("/products/residue", requireRole("Analyst", "Production", "Admin"), product.residueCheck);

// ---- Stability (domain 10) ----
router.get("/stability", stab.listStudies);
router.post("/stability", requireRole("Analyst", "QA", "Admin"), stab.createStudy);
router.post("/stability/:id/test", requireRole("Analyst", "Admin"), stab.recordTest);
router.post("/stability/:id/close", requireRole("Analyst", "QA", "Admin"), stab.closeTimepoint);

// ---- Packaging (domain 11) ----
router.get("/packaging", pack.listRuns);
router.post("/packaging", requireRole("Production", "Admin"), pack.createRun);
router.post("/packaging/:id/release", requireRole("QA", "Admin"), pack.releaseRun);
router.get("/packaging/:id/serial-export", requireRole("Production", "Regulatory", "Admin"), pack.serialExport);

// ---- Clinical (domain 12) ----
router.get("/clinical/sites", clin.listSites);
router.post("/clinical/sites", requireRole("Regulatory", "Admin"), clin.createSite);
router.put("/clinical/sites/:id", requireRole("Regulatory", "Admin"), clin.updateSite);
router.post("/clinical/sites/:id/activate", requireRole("Regulatory", "Admin"), clin.activateSite);
router.get("/clinical/events", clin.listEvents);
router.post("/clinical/events", requireRole("Regulatory", "Admin"), clin.createEvent);
router.get("/clinical/events/:id/xml", requireRole("Regulatory", "Admin"), clin.exportEventXml);

// ---- Regulatory (domain 13) ----
router.get("/regulatory/docs", reg.listDocs);
router.post("/regulatory/docs", requireRole("Regulatory", "Admin"), upload.single("file"), reg.submitDoc);

// ---- Import (domain 14) ----
router.get("/imports", imp.listImports);
router.post("/imports", requireRole("Analyst", "Production", "Admin"), upload.single("file"), imp.importFile);

export default router;
