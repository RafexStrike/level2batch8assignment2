const fs = require("fs");
const path = require("path");

// Usage:
//   node dump-codebase.cjs
//   node dump-codebase.cjs /path/to/project

const ROOT_DIR = path.resolve(process.argv[2] || "./");
const OUTPUT_FILE = path.join(ROOT_DIR, "codebase_dump.md");

// Folders to ignore
const IGNORE_DIRS = [
  "node_modules",
  ".git",
  "dist",
  "build",
  ".next",
];

// File extensions to include
const ALLOWED_EXT = [
  ".js",
  ".cjs",
  ".mjs",
  ".ts",
  ".tsx",
  ".jsx",
  ".json",
  ".md",
  ".css",
  ".html",
  ".sql",
  ".yaml",
  ".yml",
  ".toml",
  ".prisma",
];

function shouldIgnore(fullPath) {
  const relativePath = path.relative(ROOT_DIR, fullPath);
  const parts = relativePath.split(path.sep);

  return parts.some((part) => IGNORE_DIRS.includes(part));
}

function shouldIncludeFile(fullPath) {
  // Never include the generated dump file itself
  if (fullPath === OUTPUT_FILE) {
    return false;
  }

  const fileName = path.basename(fullPath);
  const ext = path.extname(fullPath);

  // Include environment examples, but NEVER actual .env files
  if (
    fileName === ".env.example" ||
    fileName.startsWith(".env.example.")
  ) {
    return true;
  }

  // Exclude all actual environment files
  if (fileName === ".env" || fileName.startsWith(".env.")) {
    return false;
  }

  return ALLOWED_EXT.includes(ext);
}

function walk(dir, fileList = []) {
  let entries;

  try {
    entries = fs.readdirSync(dir);
  } catch (err) {
    if (err.code === "ENOENT") return fileList;
    throw err;
  }

  entries.forEach((entry) => {
    const fullPath = path.join(dir, entry);

    if (shouldIgnore(fullPath)) return;

    let stat;

    try {
      // Use lstatSync to avoid infinite recursion on circular symlinks
      stat = fs.lstatSync(fullPath);
    } catch (err) {
      if (err.code === "ENOENT") return;
      throw err;
    }

    if (stat.isSymbolicLink()) return;

    if (stat.isDirectory()) {
      walk(fullPath, fileList);
    } else if (stat.isFile() && shouldIncludeFile(fullPath)) {
      fileList.push(fullPath);
    }
  });

  return fileList;
}

function getFence(content) {
  const matches = content.match(/`{3,}/g);
  const maxBackticks = matches
    ? Math.max(...matches.map((m) => m.length))
    : 0;

  return "`".repeat(Math.max(3, maxBackticks + 1));
}

function generateDump() {
  if (!fs.existsSync(ROOT_DIR) || !fs.statSync(ROOT_DIR).isDirectory()) {
    console.error(`Error: Directory does not exist -> ${ROOT_DIR}`);
    process.exit(1);
  }

  console.log(`Scanning: ${ROOT_DIR}`);

  const files = walk(ROOT_DIR);

  let output = "# Codebase Dump\n\n";

  files.forEach((file) => {
    let content;

    try {
      content = fs.readFileSync(file, "utf-8");
    } catch (err) {
      if (err.code === "ENOENT") return;
      throw err;
    }

    const relativePath = path.relative(ROOT_DIR, file);
    const ext = path.extname(file).slice(1) || "text";
    const fence = getFence(content);

    output += "\n\n---\n";
    output += `## FILE: ${relativePath}\n\n`;
    output += `${fence}${ext}\n`;
    output += content;
    output += `\n${fence}\n`;
  });

  fs.writeFileSync(OUTPUT_FILE, output);

  console.log(`Dump created: ${OUTPUT_FILE}`);
  console.log(`Files dumped: ${files.length}`);
}

generateDump();