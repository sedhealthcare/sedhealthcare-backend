// Boots a bundled local MongoDB (mongodb-memory-server) when USE_MEMORY_DB=1.
// Data is persisted to MEMORY_DB_PATH so it survives restarts. This exists so the
// Pharma module runs locally with NO system MongoDB install and NEVER touches a
// remote/Atlas/Render database.
import fs from "fs";
import net from "net";
import path from "path";

let mem; // keep a reference so it is not garbage collected / can be stopped

const portInUse = (port, host = "127.0.0.1") =>
  new Promise((resolve) => {
    const socket = net.createConnection({ port, host });
    socket.once("connect", () => { socket.end(); resolve(true); });
    socket.once("error", () => { socket.destroy(); resolve(false); });
    socket.setTimeout(800, () => { socket.destroy(); resolve(false); });
  });

export const isLocalUri = (uri = "") => {
  const m = /^mongodb(?:\+srv)?:\/\/(?:[^@/]*@)?([^/:,?]+)/i.exec(uri || "");
  const host = (m?.[1] || "").toLowerCase();
  if (!host) return false;
  // Explicitly reject anything that smells remote.
  if (/mongodb\.net|render\.com|amazonaws|azure|\+srv/i.test(uri)) return false;
  return host === "localhost" || host === "127.0.0.1" || host === "0.0.0.0" || host === "::1";
};

// Ensure a local mongod is reachable at MONGO_URI; start an in-process one if needed.
export const ensureLocalMongo = async () => {
  const uri = process.env.MONGO_URI || "";
  if (!process.env.USE_MEMORY_DB || process.env.USE_MEMORY_DB === "0") return uri;
  if (!isLocalUri(uri)) {
    throw new Error(`Refusing to start memory DB: MONGO_URI is not local -> ${uri}`);
  }
  const port = Number(process.env.MEMORY_DB_PORT || 27018);
  if (await portInUse(port)) {
    // A local mongod (ours or system) is already listening — reuse it.
    return uri;
  }
  const { MongoMemoryServer } = await import("mongodb-memory-server");
  const dbPath = path.resolve(process.env.MEMORY_DB_PATH || "./.localdb");
  fs.mkdirSync(dbPath, { recursive: true });
  mem = await MongoMemoryServer.create({
    instance: { port, dbPath, storageEngine: "wiredTiger", dbName: "sedhealthcare_pharma_test" },
  });
  console.log(`🧪 Local MongoDB (memory-server) started on port ${port}, data at ${dbPath}`);
  const stop = async () => { try { await mem?.stop({ doCleanup: false, force: true }); } catch { /* ignore */ } };
  process.on("SIGINT", async () => { await stop(); process.exit(0); });
  process.on("SIGTERM", async () => { await stop(); process.exit(0); });
  return uri;
};

export const stopLocalMongo = async () => { try { await mem?.stop({ doCleanup: false }); } catch { /* ignore */ } };
