import bcrypt from "bcryptjs";
import PharmaUser, { PHARMA_ROLES } from "../../models/pharma/PharmaUser.js";
import { handler, AppError } from "./_helpers.js";
import { record as audit } from "../../services/auditService.js";

export const listUsers = handler(async (req, res) => {
  const users = await PharmaUser.find().sort({ role: 1, username: 1 });
  res.json(users.map((u) => u.safe()));
});

export const createUser = handler(async (req, res) => {
  const { username, name, role, password, email, reason } = req.body || {};
  if (!username || !name || !role || !password) throw new AppError("username, name, role, password required");
  if (!PHARMA_ROLES.includes(role)) throw new AppError(`role must be one of ${PHARMA_ROLES.join(", ")}`);
  const exists = await PharmaUser.findOne({ username: username.toLowerCase().trim() });
  if (exists) throw new AppError("username already exists", 409);
  const user = await PharmaUser.create({
    username: username.toLowerCase().trim(), name, role, email: email || "",
    passwordHash: await bcrypt.hash(password, 10),
  });
  await audit({ entity: "PharmaUser", entityId: user._id, action: "create",
    newValue: user.safe(), reason: reason || "User provisioning", actor: req.user });
  res.status(201).json(user.safe());
});

export const unlockUser = handler(async (req, res) => {
  const user = await PharmaUser.findById(req.params.id);
  if (!user) throw new AppError("User not found", 404);
  const before = { locked: user.locked, failedLogins: user.failedLogins };
  user.locked = false; user.failedLogins = 0; user.lockedReason = "";
  await user.save();
  await audit({ entity: "PharmaUser", entityId: user._id, field: "locked", action: "unlock",
    oldValue: before, newValue: { locked: false, failedLogins: 0 },
    reason: req.body?.reason || "Admin unlock", actor: req.user });
  res.json(user.safe());
});

// Deactivate / reactivate a pharma account. A deactivated user cannot log in
// (login returns 403) and any live session is rejected (pharmaProtect returns 401).
export const setActive = (active) =>
  handler(async (req, res) => {
    const user = await PharmaUser.findById(req.params.id);
    if (!user) throw new AppError("User not found", 404);
    if (!active && String(user._id) === String(req.user.id))
      throw new AppError("You cannot deactivate your own account", 400);
    if (user.active === active)
      throw new AppError(`User is already ${active ? "active" : "inactive"}`, 409);
    const oldValue = { active: user.active };
    user.active = active;
    await user.save();
    await audit({
      entity: "PharmaUser", entityId: user._id, field: "active",
      action: active ? "activate" : "deactivate",
      oldValue, newValue: { active },
      reason: req.body?.reason || (active ? "Admin reactivation" : "Admin deactivation"),
      actor: req.user,
    });
    res.json(user.safe());
  });

// Reset a user's password. The password itself is never stored in the audit
// trail; also clears lockout so the user can sign in with the new credential.
export const resetPassword = handler(async (req, res) => {
  const { password, reason } = req.body || {};
  if (!password || String(password).length < 8)
    throw new AppError("password must be at least 8 characters");
  const user = await PharmaUser.findById(req.params.id);
  if (!user) throw new AppError("User not found", 404);
  const before = { locked: user.locked, failedLogins: user.failedLogins };
  user.passwordHash = await bcrypt.hash(String(password), 10);
  user.locked = false; user.failedLogins = 0; user.lockedReason = "";
  await user.save();
  await audit({
    entity: "PharmaUser", entityId: user._id, field: "passwordHash", action: "reset-password",
    oldValue: before, newValue: { passwordReset: true, locked: false, failedLogins: 0 },
    reason: reason || "Admin password reset", actor: req.user,
  });
  res.json(user.safe());
});
