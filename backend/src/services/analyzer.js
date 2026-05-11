import fs from "node:fs/promises";
import path from "node:path";

const supportedExtensions = new Set([
  ".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs",
  ".py", ".java", ".go", ".rs", ".php", ".rb", ".cs",
  ".html", ".css", ".scss", ".json", ".yaml", ".yml",
  ".md", ".sql", ".sh", ".env", ".example"
]);
const ignoredDirs = new Set([
  "node_modules", ".git", "dist", "build", "coverage", ".next",
  ".nuxt", "vendor", "target", ".venv", "venv", "__pycache__",
  ".idea", ".vscode", ".cache"
]);
const maxFileBytes = Number(process.env.MAX_ANALYZER_FILE_BYTES || 700_000);
const maxFiles = Number(process.env.MAX_ANALYZER_FILES || 5000);

const securityRules = [
  { pattern: /\beval\s*\(/, issue: "Avoid eval because it can execute untrusted code.", severity: "High" },
  { pattern: /child_process\.(exec|spawn|execSync)\s*\(/, issue: "Validate inputs before spawning shell commands.", severity: "High" },
  { pattern: /jwt\.sign\([^)]*secret/i, issue: "Hard-coded JWT secrets should be moved to environment variables.", severity: "High" },
  { pattern: /password\s*[:=]\s*["'][^"']+["']/i, issue: "Hard-coded credentials should not be committed.", severity: "High" },
  { pattern: /innerHTML\s*=/, issue: "Setting innerHTML can introduce XSS when content is not sanitized.", severity: "Medium" }
];

export async function analyzeProject(projectPath) {
  const files = await collectFiles(projectPath);
  const issues = [];
  const duplicateCandidates = [];
  const reviewFiles = [];

  for (const file of files) {
    const content = await fs.readFile(file, "utf8");
    const relativePath = path.relative(projectPath, file);
    issues.push(...analyzeFile(relativePath, content));
    duplicateCandidates.push(...buildDuplicateCandidates(relativePath, content));
    reviewFiles.push(toReviewFile(relativePath, content));
  }

  issues.push(...detectDuplicates(duplicateCandidates));

  const summary = {
    totalIssues: issues.length,
    securityIssues: issues.filter((issue) => issue.type === "Security").length,
    codeSmells: issues.filter((issue) => issue.type === "Quality" || issue.type === "Static").length,
    duplicateIssues: issues.filter((issue) => issue.type === "Duplicate").length,
    filesScanned: files.length,
    linesScanned: reviewFiles.reduce((total, file) => total + file.lineCount, 0)
  };

  return {
    summary,
    issues: issues.sort(sortIssues),
    reviewFiles
  };
}

async function collectFiles(root) {
  const discovered = [];

  async function walk(current) {
    if (discovered.length >= maxFiles) {
      return;
    }
    const entries = await fs.readdir(current, { withFileTypes: true });
    for (const entry of entries) {
      if (discovered.length >= maxFiles) {
        return;
      }
      if (entry.isDirectory()) {
        if (!ignoredDirs.has(entry.name)) {
          await walk(path.join(current, entry.name));
        }
        continue;
      }

      if (entry.isFile() && isSupported(entry.name)) {
        const target = path.join(current, entry.name);
        const stat = await fs.stat(target);
        if (stat.size <= maxFileBytes) {
          discovered.push(target);
        }
      }
    }
  }

  await walk(root);
  return discovered;
}

function isSupported(fileName) {
  const lower = fileName.toLowerCase();
  return supportedExtensions.has(path.extname(lower)) || lower.endsWith(".env.example");
}

function analyzeFile(file, content) {
  const issues = [];
  const lines = content.split(/\r?\n/);
  const declarations = new Map();

  lines.forEach((line, index) => {
    const lineNumber = index + 1;
    for (const rule of securityRules) {
      if (rule.pattern.test(line)) {
        issues.push(toIssue({ file, line: lineNumber, type: "Security", severity: rule.severity, message: rule.issue }));
      }
    }

    const declaration = line.match(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)/);
    if (declaration) {
      const name = declaration[1];
      if (declarations.has(name)) {
        issues.push(toIssue({
          file,
          line: lineNumber,
          type: "Static",
          severity: "Medium",
          message: `Duplicate variable declaration "${name}".`
        }));
      }
      declarations.set(name, (declarations.get(name) || 0) + 1);
    }

    if (line.length > 120) {
      issues.push(toIssue({
        file,
        line: lineNumber,
        type: "Quality",
        severity: "Low",
        message: "Line exceeds 120 characters."
      }));
    }

    if (/\b(TODO|FIXME|HACK)\b/i.test(line)) {
      issues.push(toIssue({
        file,
        line: lineNumber,
        type: "Quality",
        severity: "Low",
        message: "Unresolved TODO/FIXME/HACK marker found."
      }));
    }
  });

  issues.push(...findUnusedVariables(file, content, declarations));
  issues.push(...findComplexFunctions(file, lines));
  return issues;
}

function findUnusedVariables(file, content, declarations) {
  const issues = [];
  for (const name of declarations.keys()) {
    const uses = content.match(new RegExp(`\\b${escapeRegExp(name)}\\b`, "g")) || [];
    if (uses.length === 1 && !name.startsWith("_")) {
      const line = content.slice(0, content.indexOf(name)).split(/\r?\n/).length;
      issues.push(toIssue({
        file,
        line,
        type: "Static",
        severity: "Medium",
        message: `Variable "${name}" appears to be unused.`
      }));
    }
  }
  return issues;
}

function findComplexFunctions(file, lines) {
  const issues = [];
  let current = null;

  lines.forEach((line, index) => {
    const functionStart = line.match(/\b(function\s+\w+|\w+\s*=\s*\([^)]*\)\s*=>|\w+\s*\([^)]*\)\s*{)/);
    if (functionStart && !current) {
      current = { line: index + 1, decisions: 0, length: 0 };
    }

    if (current) {
      current.length += 1;
      current.decisions += (line.match(/\b(if|for|while|switch|catch)\b|\?\s*[^:]+:/g) || []).length;
      if (/^\s*}\s*[,;]?\s*$/.test(line)) {
        if (current.length > 60 || current.decisions > 8) {
          issues.push(toIssue({
            file,
            line: current.line,
            type: "Quality",
            severity: current.decisions > 12 ? "High" : "Medium",
            message: "Function is long or has high branching complexity."
          }));
        }
        current = null;
      }
    }
  });

  return issues;
}

function buildDuplicateCandidates(file, content) {
  const normalized = content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("//"));
  const blocks = [];

  for (let index = 0; index <= normalized.length - 6; index += 1) {
    const block = normalized.slice(index, index + 6).join("\n");
    if (block.length > 120) {
      blocks.push({ file, line: index + 1, hash: hashString(block) });
    }
  }

  return blocks;
}

function detectDuplicates(blocks) {
  const byHash = new Map();
  for (const block of blocks) {
    byHash.set(block.hash, [...(byHash.get(block.hash) || []), block]);
  }

  const issues = [];
  for (const matches of byHash.values()) {
    const uniqueLocations = new Set(matches.map((match) => `${match.file}:${match.line}`));
    if (uniqueLocations.size > 1) {
      for (const match of matches.slice(0, 5)) {
        issues.push(toIssue({
          file: match.file,
          line: match.line,
          type: "Duplicate",
          severity: "Medium",
          message: "Repeated code block detected across the project."
        }));
      }
    }
  }
  return issues;
}

function toIssue({ file, line, type, severity, message }) {
  return { id: `${file}:${line}:${type}:${message}`, file, line, type, severity, message, location: `${file}:${line}` };
}

function toReviewFile(file, content) {
  const lines = content.split(/\r?\n/);
  const numberedPreview = lines
    .slice(0, 220)
    .map((line, index) => `${index + 1}: ${line}`)
    .join("\n");

  return {
    file,
    extension: path.extname(file),
    lineCount: lines.length,
    charCount: content.length,
    preview: numberedPreview.slice(0, 18_000)
  };
}

function sortIssues(a, b) {
  const severityRank = { High: 0, Medium: 1, Low: 2 };
  return (severityRank[a.severity] ?? 3) - (severityRank[b.severity] ?? 3)
    || a.file.localeCompare(b.file)
    || a.line - b.line;
}

function hashString(value) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = ((hash << 5) - hash + value.charCodeAt(index)) | 0;
  }
  return String(hash);
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
