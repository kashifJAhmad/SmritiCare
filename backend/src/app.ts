import express from "express";
import cors from "cors";
import path from "path";

import { prisma } from "./config/database";
import authRoutes from "./routes/auth.routes";
import caregiverConnectionRoutes from "./routes/caregiverConnection.routes";
import taskRoutes from "./routes/task.routes";
import emergencyContactRoutes from "./routes/emergencyContact.routes";
import memoryRoutes from "./routes/memory.routes";
import memoryUploadRoutes from "./routes/memoryUpload.routes";
import profileImageRoutes from "./routes/profileImage.routes";
import locationRoutes from "./routes/location.routes";
import gameRoutes from "./routes/game.routes";
import syncRoutes from "./routes/sync.routes";
import alertRoutes from "./routes/alert.routes";
import caregiverEcosystemRoutes from "./routes/caregiverEcosystem.routes";
import medicalRoutes from "./routes/medical.routes";

const app = express();

const allowedCorsOrigins = new Set(
  (process.env.CORS_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
);

app.use(cors({
  origin: (origin, callback) => callback(null, Boolean(origin && allowedCorsOrigins.has(origin))),
  methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Accept", "Authorization", "Content-Type"],
  maxAge: 600,
}));

app.use(express.json());

app.use(
  "/uploads",
  express.static(
    path.join(process.cwd(), "uploads"),
  ),
);

app.get("/api/health", (_req, res) => {
  res.json({
    success: true,
    message: "SmritiCare backend is running",
  });
});

app.get("/api/health/ready", async (_req, res) => {
  try {
    await prisma.$queryRawUnsafe("SELECT 1");
    return res.status(200).json({ success: true, status: "ready" });
  } catch {
    return res.status(503).json({
      success: false,
      status: "not_ready",
      message: "Database is unavailable.",
    });
  }
});

app.use("/api/auth", authRoutes);

app.use(
  "/api/caregiver-connections",
  caregiverConnectionRoutes,
);

app.use("/api/caregiver-ecosystem", caregiverEcosystemRoutes);
app.use("/api/medical", medicalRoutes);

app.use("/api/tasks", taskRoutes);

app.use(
  "/api/emergency-contacts",
  emergencyContactRoutes,
);

app.use("/api/memories", memoryRoutes);

app.use(
  "/api/memories/upload",
  memoryUploadRoutes,
);

app.use(
  "/api/auth/profile-image",
  profileImageRoutes,
);

app.use(
  "/api/location",
  locationRoutes,
);

app.use("/api/games", gameRoutes);
app.use("/api/sync", syncRoutes);
app.use("/api/alerts", alertRoutes);

export default app;
