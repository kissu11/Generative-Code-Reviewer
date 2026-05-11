import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, "../data");
const usersPath = path.join(dataDir, "users.json");
const reportsPath = path.join(dataDir, "reports.json");

export function ensureDataFiles() {
  fs.mkdirSync(dataDir, { recursive: true });
  for (const file of [usersPath, reportsPath]) {
    if (!fs.existsSync(file)) {
      fs.writeFileSync(file, "[]\n", "utf8");
    }
  }
}

export function readJson(name) {
  ensureDataFiles();
  const target = name === "users" ? usersPath : reportsPath;
  return JSON.parse(fs.readFileSync(target, "utf8"));
}

export function writeJson(name, value) {
  ensureDataFiles();
  const target = name === "users" ? usersPath : reportsPath;
  fs.writeFileSync(target, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}
