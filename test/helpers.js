// Shared test harness: a fresh in-memory MongoDB per test file + helpers.
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import supertest from "supertest";

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret";
process.env.USE_MEMORY_DB = "0"; // the harness manages its own server

let mem;
let appRef;

export const setup = async () => {
  mem = await MongoMemoryServer.create();
  process.env.MONGO_URI = mem.getUri("sedhealthcare_pharma_test");
  await mongoose.connect(process.env.MONGO_URI);
  const mod = await import("../app.js");
  appRef = mod.default;
  const seedMod = await import("../seed/pharmaSeed.js");
  await seedMod.seed();
  return appRef;
};

export const teardown = async () => {
  await mongoose.disconnect();
  await mem?.stop();
};

export const api = () => supertest(appRef);

export const PASSWORD = "Pharma@123";

// Log in a pharma user, returning the bearer token.
export const loginAs = async (username, password = PASSWORD) => {
  const res = await supertest(appRef).post("/api/pharma/auth/login").send({ username, password });
  if (res.status !== 200) throw new Error(`login ${username} failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.token;
};

export const auth = (req, token) => req.set("Authorization", `Bearer ${token}`);

// Get a batch's _id by batchNo using an admin token.
export const batchIdByNo = async (token, batchNo) => {
  const res = await supertest(appRef).get(`/api/pharma/batches?batchNo=${batchNo}`).set("Authorization", `Bearer ${token}`);
  return res.body[0]?._id;
};
