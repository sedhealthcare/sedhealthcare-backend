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
