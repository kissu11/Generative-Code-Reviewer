import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import authRoutes from "./routes/auth.js";
import projectRoutes from "./routes/projects.js";
import { ensureDataFiles } from "./utils/store.js";

dotenv.config();

const app = express();
const port = Number(process.env.PORT || 4000);

ensureDataFiles();

app.use(cors({ 
  origin: (origin, callback) => {
    const allowed = [process.env.CLIENT_ORIGIN || "http://localhost:5173", "http://localhost:5174"];
    if (!origin || allowed.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error("Not allowed by CORS"));
    }
  }
}));
app.use(express.json({ limit: process.env.JSON_BODY_LIMIT || "10mb" }));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, name: "AI Code Review Platform API" });
});

app.use("/api/auth", authRoutes);
app.use("/api/projects", projectRoutes);

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({
    message: err.message || "Unexpected server error"
  });
});

app.listen(port, () => {
  console.log(`API listening on http://localhost:${port}`);
});
