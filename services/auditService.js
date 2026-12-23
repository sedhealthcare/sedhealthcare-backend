import AuditLog from "../models/pharma/AuditLog.js";

export class AuditError extends Error {
  constructor(message) { super(message); this.status = 400; this.code = "AUDIT_REASON"; }
}

// reason required and >= 5 chars after trim. Client time is never trusted.
export const validateReason = (reason) => {
  const r = (reason ?? "").toString().trim();
  if (r.length < 5) throw new AuditError("A reason of at least 5 characters is required");
  return r;
};

// Record one immutable audit entry. `actor` = req.user.
export const record = async ({ entity, entityId, field = "", action, oldValue = null, newValue = null, reason, actor = {} }) => {
  const r = validateReason(reason);
  return AuditLog.create({
    entity, entityId: String(entityId), field, action,
    oldValue, newValue, reason: r,
    userId: actor.id || "", userName: actor.name || "", role: actor.role || "",
    serverTime: new Date(), // SERVER time, ignore any client-supplied time
  });
};
