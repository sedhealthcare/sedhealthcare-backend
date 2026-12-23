import express from "express";
import cors from "cors";
import authRoutes from "./routes/auth.js";
import doctorRoutes from "./routes/doctors.js";
import appointmentRoutes from "./routes/appointments.js";
import labRoutes from "./routes/labs.js";
import userRoutes from "./routes/user.js";
import pharmacyRoutes from "./routes/pharmacy.js";
import adminRoutes from "./routes/admin.js";
import pharmaRoutes from "./routes/pharma.js";

const app = express();
app.use(cors({ origin: "*", credentials: false, methods: ["GET","POST","PUT","DELETE","PATCH","OPTIONS"], allowedHeaders: ["Content-Type","Authorization"] }));
// NOTE: `app.options("*", cors())` from the original server.js throws under Express 5
// (path-to-regexp v8 rejects a bare "*"). The global cors() middleware already answers
// preflight requests, so the explicit line is unnecessary and has been dropped.
app.use(express.json());

app.get("/api/health", (req, res) => res.json({ ok: true }));

app.use("/api/auth", authRoutes);
app.use("/api/doctors", doctorRoutes);
app.use("/api/appointments", appointmentRoutes);
app.use("/api/labs", labRoutes);
app.use("/api/user", userRoutes);
app.use("/api/pharmacy", pharmacyRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/pharma", pharmaRoutes);

app.use((err, req, res, next) => res.status(err.status || 500).json({ message: err.message }));

export default app;
