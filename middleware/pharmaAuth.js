import jwt from "jsonwebtoken";
import PharmaSession from "../models/pharma/PharmaSession.js";
import PharmaUser from "../models/pharma/PharmaUser.js";

const IDLE_MS = () => Number(process.env.PHARMA_IDLE_MS || 15 * 60 * 1000);

// Verify token, enforce idle timeout, refresh activity.
export const pharmaProtect = async (req, res, next) => {
  const token = req.headers.authorization?.split(" ")[1];
  if (!token) return res.status(401).json({ message: "No token" });
  let payload;
  try { payload = jwt.verify(token, process.env.JWT_SECRET); }
  catch { return res.status(401).json({ message: "Invalid token" }); }
  if (payload.kind !== "pharma") return res.status(401).json({ message: "Not a pharma session" });

  const session = await PharmaSession.findOne({ jti: payload.jti });
  if (!session || session.revoked) return res.status(401).json({ message: "Session not found" });

  const idleMs = Date.now() - new Date(session.lastActivityAt).getTime();
  if (idleMs > IDLE_MS()) {
    session.revoked = true; await session.save();
    return res.status(440).json({ message: "Session expired (idle timeout)", code: "IDLE_TIMEOUT" });
  }
  session.lastActivityAt = new Date(); await session.save();

  const user = await PharmaUser.findById(payload.id);
  if (!user || !user.active) return res.status(401).json({ message: "User inactive" });
  if (user.locked) return res.status(423).json({ message: "Account locked", code: "LOCKED" });

  req.user = { id: String(user._id), name: user.name, role: user.role, username: user.username, jti: payload.jti };
  next();
};

// Role gate. Unauthorised role ⇒ 403.
export const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) return res.status(401).json({ message: "No session" });
  if (!roles.includes(req.user.role)) {
    return res.status(403).json({ message: `Forbidden: requires role ${roles.join(" or ")}`, code: "FORBIDDEN" });
  }
  next();
};
