import crypto from "crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import PharmaUser from "../../models/pharma/PharmaUser.js";
import PharmaSession from "../../models/pharma/PharmaSession.js";

const MAX_FAILED = 5;

export const login = async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ message: "username and password required" });
  const user = await PharmaUser.findOne({ username: String(username).toLowerCase().trim() });
  if (!user) return res.status(401).json({ message: "Invalid credentials" });
  if (!user.active) return res.status(403).json({ message: "Account disabled" });
  if (user.locked) return res.status(423).json({ message: "Account locked after too many failed attempts. Contact an Admin.", code: "LOCKED" });

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    user.failedLogins += 1;
    if (user.failedLogins >= MAX_FAILED) {
      user.locked = true;
      user.lockedReason = `Locked after ${MAX_FAILED} failed logins`;
    }
    await user.save();
    const remaining = Math.max(0, MAX_FAILED - user.failedLogins);
    if (user.locked) return res.status(423).json({ message: "Account locked after 5 failed logins. Contact an Admin.", code: "LOCKED" });
    return res.status(401).json({ message: `Invalid credentials. ${remaining} attempt(s) left before lockout.`, attemptsLeft: remaining });
  }

  // success — reset counter, start session
  user.failedLogins = 0; await user.save();
  const jti = crypto.randomUUID();
  await PharmaSession.create({ jti, userId: String(user._id), lastActivityAt: new Date() });
  const token = jwt.sign({ id: String(user._id), role: user.role, kind: "pharma", jti },
    process.env.JWT_SECRET, { expiresIn: "8h" });
  res.json({ token, user: user.safe() });
};

export const me = async (req, res) => {
  const user = await PharmaUser.findById(req.user.id);
  if (!user) return res.status(404).json({ message: "Not found" });
  res.json({ user: user.safe() });
};

export const logout = async (req, res) => {
  await PharmaSession.updateOne({ jti: req.user.jti }, { revoked: true });
  res.json({ message: "Logged out" });
};
