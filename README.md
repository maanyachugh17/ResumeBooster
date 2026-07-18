# ResumeBooster

A privacy-first CLI that turns a resume archive into a local, searchable corpus
and uses relevant, redacted examples to help optimize your resume for a specific
job description.

This project does **not** train a model on 600 resumes. It uses local retrieval
plus an LLM editor, which is more effective and less likely to memorize personal
information at this dataset size.

## Privacy model

- Uploaded archives, processed text, outputs, and `.env` are ignored by Git.
- Ingestion and search run completely locally.
- Email addresses, phone numbers, URLs, profiles, and a likely header name are
  redacted during ingestion.
- Source filenames are hashed by default.
- `optimize` refuses to call OpenAI unless `--allow-external` is supplied.
- Redaction is heuristic, not a legal guarantee. Review corpus permissions before
  enabling an external API call.

## Setup

Requires Node.js 20 or newer.

```powershell
npm install
npm run check
```

## 1. Ingest the uploaded archive

```powershell
npm run ingest -- "data/uploads/Resume (File responses)-20260718T230055Z-1-001.zip"
```

Outputs:

- `data/processed/corpus.jsonl` — redacted searchable resumes
- `data/processed/manifest.json` — processing counts and failures

PDF, DOCX, and TXT files are supported. Images and video are skipped. Scanned
PDFs that contain no text are reported as failures; OCR can be added later.

## 2. Search locally

```powershell
npm run search -- "software engineer React TypeScript"
```

Or search from a saved job description:

```powershell
npm run search -- --jd "path/to/job-description.txt"
```

Search currently uses local BM25-style lexical ranking plus a small quality
tie-breaker. This avoids API cost and keeps all corpus data on-device.

## 3. Optimize your resume

Put your own resume under `data/` (untracked). Copy `.env.example` to `.env` and
add a Gemini key (OpenAI also works).

```powershell
Copy-Item .env.example .env
# edit .env and set GEMINI_API_KEY=...

# General polish (no job description)
npm run optimize -- `
  --resume "data/uploads/your-resume.pdf" `
  --general `
  --allow-external

# Job-targeted polish
npm run optimize -- `
  --resume "data/uploads/your-resume.pdf" `
  --jd "data/job-description.txt" `
  --allow-external
```

Outputs:

- `data/output/optimized-resume.md`
- `data/output/optimization-report.json`

The model is instructed to preserve facts and use `[ADD METRIC]` placeholders
instead of fabricating claims. You must still verify every generated statement.

**Never put API keys in `.env.example`.** That file can be committed. Use `.env` only.

## Development

```powershell
npm test
npm run check
npm run build
```
