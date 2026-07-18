import path from "node:path";
import { readFile, writeFile } from "node:fs/promises";
import { marked } from "marked";

const source = process.argv[2] ?? "data/output/optimized-resume.md";
const destination = process.argv[3] ?? "data/output/optimized-resume.html";
const markdown = await readFile(path.resolve(source), "utf8");
const resumeOnly = markdown
  .split(/^# Change Summary\s*$/m)[0]
  .replace(/^# Optimized Resume\s*/m, "")
  .trim();

const body = await marked.parse(resumeOnly);
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Optimized Resume</title>
<style>
  @page { size: Letter; margin: 0.38in 0.5in; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    color: #111827;
    font-family: Arial, Helvetica, sans-serif;
    font-size: 8.5pt;
    line-height: 1.16;
  }
  h1 { margin: 0 0 2px; text-align: center; font-size: 18pt; letter-spacing: 0.5px; }
  h1 + p { text-align: center; margin: 0 0 4px; }
  h2, h3 {
    margin: 6px 0 3px;
    border-bottom: 1px solid #1f2937;
    font-size: 9pt;
    letter-spacing: 0.7px;
    page-break-after: avoid;
  }
  p { margin: 1px 0; }
  ul { margin: 1px 0 3px 14px; padding: 0; }
  li { margin: 0 0 1.5px; padding-left: 1px; }
  strong { color: #111; }
  hr { display: none; }
  a { color: inherit; text-decoration: none; }
</style>
</head>
<body>${body}</body>
</html>`;

await writeFile(path.resolve(destination), html);
console.log(path.resolve(destination));
