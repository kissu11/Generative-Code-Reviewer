import { randomUUID } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import simpleGit from "simple-git";
import unzipper from "unzipper";

const workspaceRoot = path.join(os.tmpdir(), "code-reviewer-projects");

async function makeProjectDir() {
  const target = path.join(workspaceRoot, randomUUID());
  await fs.mkdir(target, { recursive: true });
  return target;
}

function assertSafeRelativePath(relativePath) {
  const normalized = path.normalize(relativePath).replace(/^(\.\.(\/|\\|$))+/, "");
  if (path.isAbsolute(normalized) || normalized.startsWith("..")) {
    throw Object.assign(new Error("Unsafe upload path rejected"), { status: 400 });
  }
  return normalized;
}

export async function cloneGitRepository(repoUrl) {
  if (!/^https?:\/\/|^git@/.test(repoUrl)) {
    throw Object.assign(new Error("Only HTTP(S) or SSH Git URLs are supported"), { status: 400 });
  }

  const target = await makeProjectDir();
  await simpleGit().clone(repoUrl, target, ["--depth", "1"]);
  return { path: target };
}

export async function prepareZipUpload(uploadPath) {
  const target = await makeProjectDir();
  const entries = createReadStream(uploadPath).pipe(unzipper.Parse({ forceStream: true }));

  for await (const entry of entries) {
    const safePath = assertSafeRelativePath(entry.path);
    const destination = path.join(target, safePath);
    if (entry.type === "Directory") {
      await fs.mkdir(destination, { recursive: true });
      entry.autodrain();
      continue;
    }
    await fs.mkdir(path.dirname(destination), { recursive: true });
    await pipeline(entry, createWriteStream(destination));
  }

  return { path: target };
}

export async function prepareFolderUpload(files) {
  const target = await makeProjectDir();
  await Promise.all(files.map(async (file) => {
    const relative = assertSafeRelativePath(file.originalname);
    const destination = path.join(target, relative);
    await fs.mkdir(path.dirname(destination), { recursive: true });
    await fs.copyFile(file.path, destination);
  }));
  return { path: target };
}

export async function preparePastedCode(code, fileName) {
  const target = await makeProjectDir();
  const safeName = fileName && /^[\w\-. /]+$/.test(fileName) ? fileName : "code.js";
  const destination = path.join(target, safeName);
  await fs.mkdir(path.dirname(destination), { recursive: true });
  await fs.writeFile(destination, code, "utf8");
  return { path: target };
}
