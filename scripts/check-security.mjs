import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const BINARY_EXTS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".ico",
  ".woff",
  ".woff2",
  ".ttf",
  ".otf",
  ".eot",
  ".pdf",
  ".zip",
  ".gz",
  ".mp3",
  ".mp4",
  ".wav",
  ".avif",
]);

const SKIP_FILES = new Set([
  "scripts/check-security.mjs",
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock",
]);

const CRITICAL_PATTERNS = [
  {
    name: "Hardcoded Gemini API key",
    regex: /\bAIza[0-9A-Za-z_-]{30,}\b/g,
  },
  {
    name: "Hardcoded OpenAI/Anthropic API key",
    regex: /\bsk-(?:proj-|ant-|live-|test-)?[A-Za-z0-9_-]{20,}\b/g,
  },
  {
    name: "Private key block",
    regex: /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----/g,
  },
  {
    name: "Public env var with sensitive name",
    regex:
      /\b(?:NEXT_PUBLIC|VITE)_[A-Z0-9_]*(?:SECRET|API_KEY|KEY|TOKEN|PASSWORD)[A-Z0-9_]*\b/g,
  },
];

const MEDIUM_PATTERNS = [
  {
    name: "Dynamic code execution (eval)",
    regex: /\beval\s*\(/g,
  },
  {
    name: "Dynamic code execution (new Function)",
    regex: /\bnew\s+Function\s*\(/g,
  },
];

function isTrackedEnvFile(filePath) {
  const base = path.posix.basename(filePath);
  if (base === ".env.example") return false;
  return base === ".env" || base.startsWith(".env.");
}

function listTrackedFiles() {
  const output = execFileSync("git", ["ls-files", "-z"], {
    encoding: "utf8",
    maxBuffer: 10 * 1024 * 1024,
  });
  return output
    .split("\0")
    .map((f) => f.trim().replaceAll("\\", "/"))
    .filter(Boolean);
}

function maskMatch(value) {
  if (value.length <= 12) return value;
  return `${value.slice(0, 8)}...${value.slice(-4)}`;
}

const files = listTrackedFiles();
const findings = [];

for (const file of files) {
  if (isTrackedEnvFile(file)) {
    findings.push({
      level: "KRITIS",
      file,
      line: 1,
      rule: "Tracked .env file",
      snippet: file,
    });
  }

  if (SKIP_FILES.has(file)) continue;
  const ext = path.posix.extname(file).toLowerCase();
  if (BINARY_EXTS.has(ext)) continue;
  if (!fs.existsSync(file)) continue;

  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    continue;
  }
  if (!stat.isFile() || stat.size > 2 * 1024 * 1024) continue;

  const content = fs.readFileSync(file, "utf8");
  if (content.includes("\0")) continue;

  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const lineText = lines[i];
    const trimmed = lineText.trim();
    const isCommentLine =
      trimmed.startsWith("//") ||
      trimmed.startsWith("*") ||
      trimmed.startsWith("/*");

    for (const pattern of CRITICAL_PATTERNS) {
      pattern.regex.lastIndex = 0;
      let match;
      while ((match = pattern.regex.exec(lineText)) !== null) {
        findings.push({
          level: "KRITIS",
          file,
          line: i + 1,
          rule: pattern.name,
          snippet: maskMatch(match[0]),
        });
      }
    }

    if (!isCommentLine) {
      for (const pattern of MEDIUM_PATTERNS) {
        pattern.regex.lastIndex = 0;
        let match;
        while ((match = pattern.regex.exec(lineText)) !== null) {
          findings.push({
            level: "SEDANG",
            file,
            line: i + 1,
            rule: pattern.name,
            snippet: match[0],
          });
        }
      }
    }
  }
}

const criticalCount = findings.filter((f) => f.level === "KRITIS").length;
const mediumCount = findings.filter((f) => f.level === "SEDANG").length;

if (findings.length === 0) {
  console.log(
    `[check-security] OK — ${files.length} tracked files scanned, 0 KRITIS, 0 SEDANG.`
  );
  process.exit(0);
}

for (const f of findings) {
  console.log(`[${f.level}] ${f.file}:${f.line} — ${f.rule} (${f.snippet})`);
}
console.log(
  `[check-security] Summary: ${criticalCount} KRITIS, ${mediumCount} SEDANG (${files.length} tracked files scanned).`
);

process.exit(criticalCount > 0 ? 1 : 0);
