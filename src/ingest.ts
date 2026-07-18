import path from "node:path";
import { mkdir, open, writeFile } from "node:fs/promises";
import AdmZip from "adm-zip";
import type {
  CorpusManifest,
  ProcessedResume,
  SupportedExtension,
} from "./types.js";
import { extractText } from "./parser.js";
import {
  extractSignals,
  normalizeText,
  redactPersonalInfo,
  stableId,
} from "./text.js";

const SUPPORTED = new Set<SupportedExtension>([".pdf", ".docx", ".txt"]);
const MAX_FILE_BYTES = 15 * 1024 * 1024;

export interface IngestOptions {
  archivePath: string;
  outputDirectory?: string;
  keepNames?: boolean;
}

export async function ingestArchive(options: IngestOptions): Promise<CorpusManifest> {
  const archivePath = path.resolve(options.archivePath);
  const outputDirectory = path.resolve(options.outputDirectory ?? "data/processed");
  await mkdir(outputDirectory, { recursive: true });

  const corpusPath = path.join(outputDirectory, "corpus.jsonl");
  const corpusFile = await open(corpusPath, "w");
  const zip = new AdmZip(archivePath);
  const entries = zip.getEntries().filter((entry) => !entry.isDirectory);
  const failures: CorpusManifest["failures"] = [];
  let processed = 0;
  let skipped = 0;

  try {
    for (const [index, entry] of entries.entries()) {
      const sourceName = path.basename(entry.entryName);
      const extension = path.extname(sourceName).toLowerCase() as SupportedExtension;
      const sourceRef = options.keepNames ? sourceName : `${stableId(entry.entryName)}${extension}`;

      if (
        entry.entryName.includes("__MACOSX") ||
        sourceName.startsWith("._") ||
        !SUPPORTED.has(extension)
      ) {
        skipped++;
        continue;
      }

      try {
        if (entry.header.size > MAX_FILE_BYTES) {
          throw new Error(`File exceeds ${MAX_FILE_BYTES / 1024 / 1024} MB safety limit`);
        }
        const rawText = await extractText(entry.getData(), extension);
        const text = redactPersonalInfo(normalizeText(rawText));
        if (text.length < 100) throw new Error("No usable text extracted (possibly scanned)");

        const resume: ProcessedResume = {
          id: stableId(entry.entryName),
          sourceName: sourceRef,
          sourceExtension: extension,
          text,
          searchText: text.toLowerCase(),
          signals: extractSignals(text),
          processedAt: new Date().toISOString(),
        };
        await corpusFile.write(`${JSON.stringify(resume)}\n`);
        processed++;
      } catch (error) {
        failures.push({
          sourceName: sourceRef,
          reason: error instanceof Error ? error.message : String(error),
        });
      }

      if ((index + 1) % 25 === 0 || index + 1 === entries.length) {
        process.stdout.write(
          `\rProcessed ${index + 1}/${entries.length} entries (${processed} usable)`,
        );
      }
    }
  } finally {
    await corpusFile.close();
  }
  process.stdout.write("\n");

  const manifest: CorpusManifest = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    archiveName: path.basename(archivePath),
    totalEntries: entries.length,
    processed,
    skipped,
    failed: failures.length,
    failures,
  };
  await writeFile(
    path.join(outputDirectory, "manifest.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
  return manifest;
}
