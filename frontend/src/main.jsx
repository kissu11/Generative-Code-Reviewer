import React, { useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import axios from "axios";
import { AnimatePresence, motion } from "framer-motion";
import * as Select from "@radix-ui/react-select";
import {
  AlertTriangle,
  Archive,
  BrainCircuit,
  Check,
  ChevronDown,
  Code2,
  FileCode2,
  FolderUp,
  GitBranch,
  Lightbulb,
  Loader2,
  LogOut,
  MapPin,
  MessageCircle,
  Send,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  X
} from "lucide-react";
import "./styles.css";

const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || "http://localhost:4000/api" });

function App() {
  const [session, setSession] = useState(() => JSON.parse(localStorage.getItem("session") || "null"));
  const [reports, setReports] = useState([]);
  const [activeReport, setActiveReport] = useState(null);

  const authenticatedApi = useMemo(() => {
    const instance = axios.create({ baseURL: api.defaults.baseURL });
    instance.interceptors.request.use((config) => {
      if (session?.token) {
        config.headers.Authorization = `Bearer ${session.token}`;
      }
      return config;
    });
    return instance;
  }, [session]);

  function handleSession(nextSession) {
    localStorage.setItem("session", JSON.stringify(nextSession));
    setSession(nextSession);
  }

  function logout() {
    localStorage.removeItem("session");
    setSession(null);
    setReports([]);
    setActiveReport(null);
  }

  if (!session) {
    return <AuthScreen onSession={handleSession} />;
  }

  return (
    <Dashboard
      api={authenticatedApi}
      reports={reports}
      setReports={setReports}
      activeReport={activeReport}
      setActiveReport={setActiveReport}
      session={session}
      onLogout={logout}
    />
  );
}

function AuthScreen({ onSession }) {
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const endpoint = mode === "login" ? "/auth/login" : "/auth/signup";
      const { data } = await api.post(endpoint, form);
      onSession(data);
    } catch (err) {
      setError(err.response?.data?.message || "Authentication failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-shell">
      <div className="ambient-dots" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
      <div className="auth-visual">
        <div className="scan-line" />
        <Code2 size={72} />
        <h2>Review entire projects with line-level AI guidance.</h2>
        <div className="visual-grid">
          <span>Security</span>
          <span>Quality</span>
          <span>Duplicates</span>
          <span>Architecture</span>
        </div>
      </div>
      <section className="auth-panel">
        <div className="brand-mark"><BrainCircuit size={30} /></div>
        <h1>AI Code Review Platform</h1>
        <p>Sign in to analyze repositories, ZIP archives, folders, and pasted code with Groq-powered LangChain suggestions.</p>
        <form onSubmit={submit} className="stack">
          {mode === "signup" && (
            <label>
              Name
              <input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required />
            </label>
          )}
          <label>
            Email
            <input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required />
          </label>
          <label>
            Password
            <input type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} required minLength={6} />
          </label>
          {error && <div className="error">{error}</div>}
          <button className="primary" disabled={busy}>
            {busy && <Loader2 className="spin" size={18} />}
            {mode === "login" ? "Log in" : "Create account"}
          </button>
        </form>
        <button className="text-button" onClick={() => setMode(mode === "login" ? "signup" : "login")}>
          {mode === "login" ? "Need an account? Sign up" : "Already registered? Log in"}
        </button>
      </section>
    </main>
  );
}

function Dashboard({ api, reports, setReports, activeReport, setActiveReport, session, onLogout }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [repoUrl, setRepoUrl] = useState("");

  async function refreshReports() {
    const { data } = await api.get("/projects/reports");
    setReports(data);
    setActiveReport(data[0] || null);
  }

  React.useEffect(() => {
    refreshReports().catch(() => setError("Could not load reports"));
  }, []);

  async function analyzeGit(event) {
    event.preventDefault();
    await runAnalysis(() => api.post("/projects/analyze/git", { repoUrl }));
    setRepoUrl("");
  }

  async function analyzeZip(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const payload = new FormData();
    payload.append("archive", file);
    await runAnalysis(() => api.post("/projects/analyze/zip", payload));
    event.target.value = "";
  }

  async function analyzeFolder(event) {
    const files = Array.from(event.target.files || []);
    if (!files.length) return;
    const payload = new FormData();
    payload.append("projectName", files[0].webkitRelativePath.split("/")[0] || "Uploaded folder");
    files.forEach((file) => payload.append("files", file, file.webkitRelativePath || file.name));
    await runAnalysis(() => api.post("/projects/analyze/folder", payload));
    event.target.value = "";
  }

  async function analyzePastedCode(code) {
    if (!code.trim()) {
      setError("Please paste some code to analyze");
      return;
    }
    await runAnalysis(() => api.post("/projects/analyze/paste", { code, fileName: "pasted-code.js" }));
  }

  async function runAnalysis(callback) {
    setBusy(true);
    setError("");
    try {
      const { data } = await callback();
      setReports((current) => [data, ...current]);
      setActiveReport(data);
    } catch (err) {
      setError(err.response?.data?.message || "Analysis failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="app-shell">
      <div className="app-glow" aria-hidden="true" />
      <aside className="sidebar">
        <div>
          <div className="brand-row"><Code2 /> <strong>Code Review AI</strong></div>
          <p className="muted">Signed in as {session.user.name}</p>
        </div>
        <div className="mini-metrics">
          <span><strong>{reports.length}</strong> reports</span>
          <span><strong>{activeReport?.summary?.totalIssues || 0}</strong> active issues</span>
        </div>
        <form className="git-form" onSubmit={analyzeGit}>
          <label>
            Git repository URL
            <input value={repoUrl} onChange={(event) => setRepoUrl(event.target.value)} placeholder="https://github.com/org/repo.git" />
          </label>
          <button className="primary" disabled={busy || !repoUrl}><GitBranch size={18} /> Analyze Git</button>
        </form>
        <div className="upload-grid">
          <label className="upload-button">
            <Archive size={18} /> ZIP
            <input type="file" accept=".zip" onChange={analyzeZip} />
          </label>
          <label className="upload-button">
            <FolderUp size={18} /> Folder
            <input type="file" webkitdirectory="true" directory="" multiple onChange={analyzeFolder} />
          </label>
        </div>
        {busy && <div className="status"><Loader2 className="spin" size={18} /> Running chunked analysis...</div>}
        {error && <div className="error">{error}</div>}
        <ReportList reports={reports} activeReport={activeReport} onSelect={setActiveReport} />
        <button className="ghost" onClick={onLogout}><LogOut size={18} /> Log out</button>
      </aside>
      <ReportView report={activeReport} busy={busy} onAnalyzeCode={analyzePastedCode} />
    </main>
  );
}

function ReportList({ reports, activeReport, onSelect }) {
  return (
    <section className="report-list">
      <div className="section-title">
        <h2>Reports</h2>
        <span>{reports.length}</span>
      </div>
      <div className="report-scroll">
        {reports.length === 0 && <p className="muted">No scans yet.</p>}
        <AnimatePresence initial={false}>
          {reports.map((report) => (
            <motion.button
              key={report.id}
              layout
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className={activeReport?.id === report.id ? "report-item active" : "report-item"}
              onClick={() => onSelect(report)}
            >
              <span>{report.projectName}</span>
              <small>{new Date(report.createdAt).toLocaleString()}</small>
            </motion.button>
          ))}
        </AnimatePresence>
      </div>
    </section>
  );
}

function ReportView({ report, busy, onAnalyzeCode }) {
  const [severity, setSeverity] = useState("All");
  const [type, setType] = useState("All");
  const [selectedIssueId, setSelectedIssueId] = useState(null);
  const [isIssueModalOpen, setIsIssueModalOpen] = useState(false);
  const [composerValue, setComposerValue] = useState("");

  if (!report) {
    return (
      <section className="empty-state empty-state-with-composer">
        <div>
          <UploadCloud size={46} />
          <h1>Run a review to see results</h1>
          <p>Upload a ZIP, select a folder, connect a Git repository, or paste code below.</p>
        </div>
        <IssueComposer
          value={composerValue}
          onChange={setComposerValue}
          selectedIssue={null}
          guide={null}
          busy={busy}
          onAnalyzeCode={onAnalyzeCode}
        />
      </section>
    );
  }

  const issues = report.issues.filter((issue) => {
    return (severity === "All" || issue.severity === severity) && (type === "All" || issue.type === type);
  });
  const selectedIssue = issues.find((issue) => issue.id === selectedIssueId) || issues[0] || null;
  const selectedSuggestion = selectedIssue ? findSuggestionForIssue(report.aiSuggestions || [], selectedIssue) : null;
  const issueGuide = selectedIssue ? buildIssueGuide(selectedIssue, selectedSuggestion) : null;

  function openIssue(issueId) {
    setSelectedIssueId(issueId);
    setIsIssueModalOpen(true);
  }

  function closeIssue() {
    setIsIssueModalOpen(false);
  }

  return (
    <motion.section className="report-view" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <header className="report-header">
        <div>
          <h1>{report.projectName}</h1>
          <p>{report.summary.filesScanned} files and {report.summary.linesScanned || 0} lines scanned from {report.inputType}</p>
        </div>
        <div className="score-pill"><Sparkles size={18} /> {report.summary.totalIssues} findings</div>
      </header>
      <div className="metric-grid">
        <Metric label="Security" value={report.summary.securityIssues} tone="danger" />
        <Metric label="Code smells" value={report.summary.codeSmells} tone="warn" />
        <Metric label="Duplicates" value={report.summary.duplicateIssues} tone="info" />
        <Metric label="Files" value={report.summary.filesScanned} tone="neutral" />
      </div>
      <div className="filters">
        <SelectField value={severity} onValueChange={(value) => { setSeverity(value); setSelectedIssueId(null); }} options={["All", "High", "Medium", "Low"]} />
        <SelectField value={type} onValueChange={(value) => { setType(value); setSelectedIssueId(null); }} options={["All", "Security", "Static", "Quality", "Duplicate"]} />
      </div>
      <div className="review-workspace">
        <section className="issues-panel">
          <div className="section-title">
            <h2>Issues</h2>
            <span>{issues.length}</span>
          </div>
          <div className="issue-table">
            <AnimatePresence initial={false}>
              {issues.map((issue) => (
                <IssueRow
                  key={issue.id}
                  issue={issue}
                  active={selectedIssue?.id === issue.id}
                  onSelect={() => openIssue(issue.id)}
                />
              ))}
            </AnimatePresence>
            {issues.length === 0 && <p className="muted">No issues match the current filters.</p>}
          </div>
          <IssueComposer
            value={composerValue}
            onChange={setComposerValue}
            selectedIssue={selectedIssue}
            guide={issueGuide}
            busy={busy}
            onAnalyzeCode={onAnalyzeCode}
          />
        </section>
      </div>
      <IssueModal open={isIssueModalOpen} onClose={closeIssue}>
        {issueGuide ? (
          <IssueDetail key={selectedIssue.id} issue={selectedIssue} guide={issueGuide} onClose={closeIssue} />
        ) : (
          <motion.div className="detail-empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <ShieldCheck size={34} />
            <h2>No issue selected</h2>
            <p>Choose a finding to inspect the problem and a practical fix path.</p>
          </motion.div>
        )}
      </IssueModal>
    </motion.section>
  );
}

function IssueComposer({ value, onChange, selectedIssue, guide, busy, onAnalyzeCode }) {
  const [reply, setReply] = useState("");

  function askQuestion() {
    if (!value.trim()) return;
    if (!selectedIssue || !guide) {
      setReply("Select an issue first so the answer can focus on the right file, line, and fix path.");
      return;
    }
    setReply(`For ${selectedIssue.file}:${selectedIssue.line}, this ${selectedIssue.severity.toLowerCase()} ${selectedIssue.type.toLowerCase()} finding is about ${guide.problem} ${guide.solution}`);
    onChange("");
  }

  async function analyzeCode() {
    if (!value.trim() || busy) return;
    setReply("");
    await onAnalyzeCode(value);
    onChange("");
  }

  return (
    <div className="issue-composer-shell">
      {reply && <div className="issue-composer-reply">{reply}</div>}
      <div className="issue-composer">
        <div className="composer-icon"><MessageCircle size={18} /></div>
        <textarea
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={selectedIssue ? `Ask about ${selectedIssue.file}:${selectedIssue.line}, or paste code to scan` : "Ask about issues, or paste code to scan"}
          aria-label="Ask about issues or paste code to analyze"
          rows={1}
        />
        <div className="composer-actions">
          <button className="composer-button secondary" type="button" onClick={askQuestion} disabled={!value.trim()}>
            <Send size={16} /> Ask
          </button>
          <button className="composer-button primary-action" type="button" onClick={analyzeCode} disabled={busy || !value.trim()}>
            {busy ? <Loader2 className="spin" size={16} /> : <FileCode2 size={16} />}
            Analyze
          </button>
        </div>
      </div>
    </div>
  );
}

function Metric({ label, value, tone }) {
  return (
    <motion.article className={`metric ${tone}`} whileHover={{ y: -3 }}>
      <span>{label}</span>
      <strong>{value}</strong>
    </motion.article>
  );
}

function IssueRow({ issue, active, onSelect }) {
  return (
    <motion.button
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      whileHover={{ x: 3 }}
      className={active ? "issue-row active" : "issue-row"}
      onClick={onSelect}
    >
      <div className={`severity ${issue.severity.toLowerCase()}`}>{issue.severity}</div>
      <div>
        <strong>{issue.message}</strong>
        <p>{issue.location || `${issue.file}:${issue.line}`} • {issue.type}</p>
      </div>
      <AlertTriangle size={18} />
    </motion.button>
  );
}

function IssueModal({ open, onClose, children }) {
  React.useEffect(() => {
    if (!open) return undefined;

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    document.body.classList.add("modal-open");
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.classList.remove("modal-open");
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={onClose}
        >
          <motion.div
            className="issue-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Issue details"
            initial={{ opacity: 0, y: 22, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.2 }}
            onMouseDown={(event) => event.stopPropagation()}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function IssueDetail({ issue, guide, onClose }) {
  return (
    <motion.article
      className="issue-detail"
      initial={{ opacity: 0, x: 18 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -18 }}
      transition={{ duration: 0.22 }}
    >
      <div className="detail-hero">
        <div>
          <span className={`severity ${issue.severity.toLowerCase()}`}>{issue.severity}</span>
          <h2>{guide.title}</h2>
          <p><MapPin size={15} /> {issue.location || `${issue.file}:${issue.line}`} • {issue.type}</p>
        </div>
        <div className="detail-actions">
          <Lightbulb size={32} />
          <button className="icon-button" type="button" onClick={onClose} aria-label="Close issue details">
            <X size={18} />
          </button>
        </div>
      </div>
      <div className="detail-scroll">
        <DetailBlock title="Problem" body={guide.problem} />
        <DetailBlock title="Why It Matters" body={guide.impact} />
        <DetailBlock title="Suggested Solution" body={guide.solution} />
        <div className="example-box">
          <h3>Example Direction</h3>
          <pre>{guide.example}</pre>
        </div>
        <div className="action-list">
          {guide.actions.map((action) => (
            <div key={action}><Check size={16} /> <span>{action}</span></div>
          ))}
        </div>
      </div>
    </motion.article>
  );
}

function DetailBlock({ title, body }) {
  return (
    <section className="detail-block">
      <h3>{title}</h3>
      <p>{body}</p>
    </section>
  );
}

function SelectField({ value, onValueChange, options }) {
  return (
    <Select.Root value={value} onValueChange={onValueChange}>
      <Select.Trigger className="select-trigger" aria-label="Filter">
        <Select.Value />
        <Select.Icon><ChevronDown size={16} /></Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content className="select-content" position="popper" sideOffset={6}>
          <Select.Viewport>
            {options.map((option) => (
              <Select.Item className="select-item" key={option} value={option}>
                <Select.ItemText>{option}</Select.ItemText>
                <Select.ItemIndicator><Check size={14} /></Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}

function findSuggestionForIssue(suggestions, issue) {
  const location = issue.location || `${issue.file}:${issue.line}`;
  return suggestions.find((suggestion) => suggestion.location === location)
    || suggestions.find((suggestion) => suggestion.file === issue.file && Number(suggestion.line) === Number(issue.line))
    || suggestions.find((suggestion) => suggestion.type === issue.type && suggestion.severity === issue.severity);
}

function buildIssueGuide(issue, suggestion) {
  const recommendation = suggestion?.recommendation || defaultRecommendation(issue);
  return {
    title: suggestion?.title || issue.message,
    problem: suggestion?.detail || issue.message,
    impact: impactFor(issue),
    solution: recommendation,
    example: exampleFor(issue),
    actions: [
      `Open ${issue.file} around line ${issue.line}.`,
      "Confirm the flagged code path is still used by the current feature.",
      recommendation,
      "Add or update a focused test before merging the fix."
    ]
  };
}

function impactFor(issue) {
  if (issue.type === "Security") {
    return "This can expose the app to unsafe execution, leaked secrets, injection, or user-controlled behavior that is hard to audit.";
  }
  if (issue.type === "Duplicate") {
    return "Repeated logic tends to drift over time, which makes future fixes slower and creates inconsistent behavior.";
  }
  if (issue.message.toLowerCase().includes("unused")) {
    return "Unused code makes the file harder to scan and can hide unfinished or incorrectly wired behavior.";
  }
  return "This increases maintenance cost and makes the next change more likely to introduce a regression.";
}

function defaultRecommendation(issue) {
  if (issue.type === "Security") {
    return "Replace the risky pattern with a constrained API, validate input, and move secrets or configuration into environment variables.";
  }
  if (issue.type === "Duplicate") {
    return "Extract the shared behavior into a small function or module after checking that both copies should behave the same way.";
  }
  if (issue.message.toLowerCase().includes("unused")) {
    return "Remove the declaration, or connect it to the intended code path if it represents missing behavior.";
  }
  return "Refactor the smallest possible area, keep behavior unchanged, and cover it with a regression test.";
}

function exampleFor(issue) {
  if (issue.type === "Security" && issue.message.toLowerCase().includes("eval")) {
    return "Before: eval(userInput)\nAfter: use a parser, lookup table, or explicit command map for allowed operations.";
  }
  if (issue.type === "Security") {
    return "Before: const secret = \"value\"\nAfter: const secret = process.env.SECRET_NAME";
  }
  if (issue.type === "Duplicate") {
    return "Before: copy the same block in two files\nAfter: import { sharedHelper } from \"./sharedHelper\"";
  }
  if (issue.message.toLowerCase().includes("unused")) {
    return "Before: const unusedValue = computeValue()\nAfter: remove it, or pass it to the component/function that needs it.";
  }
  return "Before: one large branch-heavy block\nAfter: extract named helpers and test each visible behavior.";
}

createRoot(document.getElementById("root")).render(<App />);
