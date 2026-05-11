import { ChatGroq } from "@langchain/groq";

const maxIssuesForAi = Number(process.env.MAX_AI_ISSUES || 30);
const maxFilesForAi = Number(process.env.MAX_AI_FILES || 24);
const fileBatchSize = Number(process.env.AI_FILE_BATCH_SIZE || 4);

export async function buildAiSuggestions(analysis) {
  const prioritizedIssues = analysis.issues.slice(0, maxIssuesForAi);

  if (!process.env.GROQ_API_KEY) {
    return fallbackSuggestions(prioritizedIssues);
  }

  try {
    const model = new ChatGroq({
      apiKey: process.env.GROQ_API_KEY,
      model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
      temperature: 0.15,
      maxTokens: Number(process.env.GROQ_MAX_TOKENS || 4096)
    });

    const files = selectFilesForReview(analysis);
    const batches = chunk(files, fileBatchSize);
    const suggestions = [];

    for (const batch of batches) {
      const response = await model.invoke([
        {
          role: "system",
          content: [
            "You are a senior application-security and code-quality reviewer.",
            "Review the supplied static-analysis findings and line-numbered file previews.",
            "Return only valid JSON with this exact shape:",
            "{\"suggestions\":[{\"title\":\"short finding title\",\"severity\":\"High|Medium|Low\",\"type\":\"Security|Static|Quality|Duplicate|Architecture\",\"file\":\"path\",\"line\":1,\"detail\":\"clear explanation\",\"recommendation\":\"specific fix\",\"confidence\":\"High|Medium|Low\"}],\"summary\":\"2-4 sentence executive summary\"}.",
            "Prefer precise file and line references. Do not invent files that are not present."
          ].join(" ")
        },
        {
          role: "user",
          content: JSON.stringify({
            projectSummary: analysis.summary,
            knownIssues: prioritizedIssues,
            files: batch
          })
        }
      ]);

      const parsed = parseAiJson(response.content);
      suggestions.push(...normalizeAiSuggestions(parsed.suggestions || []));
      if (parsed.summary && !suggestions.some((item) => item.title === "AI review summary")) {
        suggestions.unshift({
          title: "AI review summary",
          severity: "Medium",
          type: "Architecture",
          file: "",
          line: 1,
          location: "Project",
          detail: parsed.summary,
          recommendation: "Use the prioritized findings below as the implementation checklist.",
          confidence: "Medium"
        });
      }
    }

    return suggestions.length ? suggestions.slice(0, 40) : fallbackSuggestions(prioritizedIssues);
  } catch (err) {
    return [
      ...fallbackSuggestions(prioritizedIssues),
      {
        title: "AI service unavailable",
        severity: "Low",
        type: "Architecture",
        file: "",
        line: 1,
        location: "AI provider",
        detail: err.message,
        recommendation: "Check GROQ_API_KEY, GROQ_MODEL, rate limits, and network access.",
        confidence: "High"
      }
    ];
  }
}

function selectFilesForReview(analysis) {
  const issueFiles = new Set(analysis.issues.map((issue) => issue.file));
  const issueBacked = analysis.reviewFiles.filter((file) => issueFiles.has(file.file));
  const remainder = analysis.reviewFiles.filter((file) => !issueFiles.has(file.file));
  return [...issueBacked, ...remainder]
    .sort((a, b) => scoreFile(b) - scoreFile(a))
    .slice(0, maxFilesForAi);
}

function scoreFile(file) {
  const extScores = new Map([
    [".js", 10], [".jsx", 10], [".ts", 10], [".tsx", 10],
    [".py", 9], [".java", 8], [".go", 8], [".rs", 8],
    [".sql", 7], [".sh", 7], [".env", 7]
  ]);
  return (extScores.get(file.extension) || 4) + Math.min(file.lineCount / 200, 5);
}

function parseAiJson(content) {
  const text = Array.isArray(content)
    ? content.map((part) => part.text || "").join("\n")
    : String(content || "");
  const fenced = text.match(/```json\s*([\s\S]*?)```/i);
  const candidate = fenced?.[1] || text.match(/\{[\s\S]*\}/)?.[0] || "{}";
  return JSON.parse(candidate);
}

function normalizeAiSuggestions(suggestions) {
  return suggestions.map((item) => {
    const line = Number(item.line || 1);
    const file = String(item.file || "");
    return {
      title: String(item.title || "Review suggestion").slice(0, 120),
      severity: normalizeEnum(item.severity, ["High", "Medium", "Low"], "Medium"),
      type: normalizeEnum(item.type, ["Security", "Static", "Quality", "Duplicate", "Architecture"], "Quality"),
      file,
      line,
      location: file ? `${file}:${line}` : "Project",
      detail: String(item.detail || "Review this code path carefully."),
      recommendation: String(item.recommendation || "Apply a focused fix and add regression coverage."),
      confidence: normalizeEnum(item.confidence, ["High", "Medium", "Low"], "Medium")
    };
  });
}

function normalizeEnum(value, allowed, fallback) {
  return allowed.includes(value) ? value : fallback;
}

function fallbackSuggestions(issues) {
  if (!issues.length) {
    return [{
      title: "Clean scan",
      severity: "Low",
      type: "Quality",
      file: "",
      line: 1,
      location: "Project",
      detail: "No issues were detected in the supported files scanned by the analyzer.",
      recommendation: "Run the app test suite and review generated/unsupported files separately before release.",
      confidence: "High"
    }];
  }

  return issues.slice(0, 10).map((issue) => ({
    title: `${issue.severity} ${issue.type}`,
    severity: issue.severity,
    type: issue.type,
    file: issue.file,
    line: issue.line,
    location: issue.location || `${issue.file}:${issue.line}`,
    detail: issue.message,
    recommendation: suggestionFor(issue),
    confidence: "High"
  }));
}

function suggestionFor(issue) {
  if (issue.type === "Security") {
    return "Prioritize this finding first. Validate inputs, move secrets into environment variables, and avoid APIs that execute or inject unsanitized content.";
  }
  if (issue.type === "Duplicate") {
    return "Extract the repeated block into a shared function or module after confirming both locations should evolve together.";
  }
  if (issue.message.includes("unused")) {
    return "Remove the unused variable or wire it into the intended code path to keep the implementation easier to read.";
  }
  return "Simplify this code in a small focused refactor, then add or update tests around the changed behavior.";
}

function chunk(items, size) {
  const batches = [];
  for (let index = 0; index < items.length; index += size) {
    batches.push(items.slice(index, index + size));
  }
  return batches;
}
