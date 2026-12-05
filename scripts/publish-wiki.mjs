#!/usr/bin/env node
// Publishes version-controlled wiki/*.md pages from the main repo to GitHub Wiki
// (https://github.com/MelodyHSong/Limina.wiki.git), automatically converting
// internal relative `.md` links into native GitHub Wiki page links.

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const wikiSrcDir = path.join(repoRoot, "wiki");
const wikiRemote = process.env.LIMINA_WIKI_REMOTE || "https://github.com/MelodyHSong/Limina.wiki.git";

if (!fs.existsSync(wikiSrcDir)) {
  console.error("Error: wiki/ directory not found.");
  process.exit(1);
}

const mdFiles = fs.readdirSync(wikiSrcDir).filter((f) => f.endsWith(".md"));
if (mdFiles.length === 0) {
  console.error("Error: No markdown files found in wiki/.");
  process.exit(1);
}

const wikiPageNames = new Set(mdFiles.map((f) => f.replace(/\.md$/, "")));
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "limina-wiki-"));

function runGit(args, cwd) {
  return execFileSync("git", args, { cwd, stdio: "inherit" });
}

try {
  console.log(`Cloning ${wikiRemote}...`);
  try {
    runGit(["clone", wikiRemote, tmpDir], repoRoot);
  } catch {
    console.error("\nCould not clone GitHub Wiki remote.");
    console.error("If this is the first time publishing the Wiki:");
    console.error("  1. Open https://github.com/MelodyHSong/Limina/wiki");
    console.error("  2. Click 'Create the first page' and click 'Save Page'");
    console.error("  3. Re-run: node scripts/publish-wiki.mjs\n");
    process.exit(1);
  }

  for (const file of mdFiles) {
    let content = fs.readFileSync(path.join(wikiSrcDir, file), "utf8");

    // Convert internal wiki links `[Label](Page-Name.md)` -> `[Label](Page-Name)`
    content = content.replace(/\]\(([A-Za-z0-9_-]+)\.md(#[^)]+)?\)/g, (match, page, hash = "") => {
      return wikiPageNames.has(page) ? `](${page}${hash})` : match;
    });

    // Convert `../CONTRIBUTING.md` -> full GitHub blob link so it works on GitHub Wiki
    content = content.replace(/\]\(\.\.\/([A-Za-z0-9_.-]+)\)/g, "](https://github.com/MelodyHSong/Limina/blob/main/$1)");

    fs.writeFileSync(path.join(tmpDir, file), content, "utf8");
  }

  runGit(["add", "-A"], tmpDir);
  const status = execFileSync("git", ["status", "--porcelain"], { cwd: tmpDir, encoding: "utf8" }).trim();
  if (!status) {
    console.log("GitHub Wiki is already up to date.");
  } else {
    runGit(["commit", "-m", "docs(wiki): sync Limina documentation from repo wiki/"], tmpDir);
    runGit(["push", "origin", "HEAD"], tmpDir);
    console.log(`Published ${mdFiles.length} wiki pages to ${wikiRemote}`);
  }
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
