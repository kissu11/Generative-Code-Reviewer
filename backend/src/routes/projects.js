import express from "express";
import multer from "multer";
import { randomUUID } from "node:crypto";
import os from "node:os";
import path from "node:path";
import { requireAuth } from "../middleware/auth.js";
import { buildAiSuggestions } from "../services/aiService.js";
import { analyzeProject } from "../services/analyzer.js";
import { cloneGitRepository, prepareFolderUpload, preparePastedCode, prepareZipUpload } from "../services/projectProcessor.js";
import { readJson, writeJson } from "../utils/store.js";

const router = express.Router();
const upload = multer({
  dest: path.join(os.tmpdir(), "code-reviewer-uploads"),
  limits: {
    fileSize: Number(process.env.MAX_UPLOAD_BYTES || 1024 * 1024 * 1024),
    files: Number(process.env.MAX_UPLOAD_FILES || 20000)
  }
});

router.use(requireAuth);

router.get("/reports", (req, res) => {
  const reports = readJson("reports")
    .filter((report) => report.userId === req.user.id)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json(reports);
});

router.post("/analyze/git", async (req, res, next) => {
  try {
    const { repoUrl } = req.body;
    if (!repoUrl) {
      return res.status(400).json({ message: "Git repository URL is required" });
    }

    const project = await cloneGitRepository(repoUrl);
    const report = await createReport({ req, projectName: repoUrl, projectPath: project.path, inputType: "git" });
    res.status(201).json(report);
  } catch (err) {
    next(err);
  }
});

router.post("/analyze/zip", upload.single("archive"), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "ZIP file is required" });
    }

    const project = await prepareZipUpload(req.file.path);
    const report = await createReport({ req, projectName: req.file.originalname, projectPath: project.path, inputType: "zip" });
    res.status(201).json(report);
  } catch (err) {
    next(err);
  }
});

router.post("/analyze/folder", upload.array("files", 500), async (req, res, next) => {
  try {
    if (!req.files?.length) {
      return res.status(400).json({ message: "Folder files are required" });
    }

    const project = await prepareFolderUpload(req.files);
    const report = await createReport({ req, projectName: req.body.projectName || "Uploaded folder", projectPath: project.path, inputType: "folder" });
    res.status(201).json(report);
  } catch (err) {
    next(err);
  }
});

router.post("/analyze/paste", async (req, res, next) => {
  try {
    const { code, fileName } = req.body;
    if (!code) {
      return res.status(400).json({ message: "Code is required" });
    }

    const project = await preparePastedCode(code, fileName);
    const report = await createReport({ req, projectName: fileName || "Pasted code", projectPath: project.path, inputType: "paste" });
    res.status(201).json(report);
  } catch (err) {
    next(err);
  }
});

async function createReport({ req, projectName, projectPath, inputType }) {
  const analysis = await analyzeProject(projectPath);
  const aiSuggestions = await buildAiSuggestions(analysis);
  const { reviewFiles, ...persistedAnalysis } = analysis;
  const reports = readJson("reports");
  const report = {
    id: randomUUID(),
    userId: req.user.id,
    projectName,
    inputType,
    createdAt: new Date().toISOString(),
    ...persistedAnalysis,
    aiSuggestions
  };

  reports.push(report);
  writeJson("reports", reports);
  return report;
}

export default router;
