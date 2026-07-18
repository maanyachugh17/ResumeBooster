import path from "node:path";
import { readFile } from "node:fs/promises";
import mammoth from "mammoth";
import { PDFParse } from "pdf-parse";
import type { SupportedExtension } from "./types.js";
import { normalizeText } from "./text.js";

export async function extractText(
  buffer: Buffer,
  extension: SupportedExtension,
): Promise<string> {
  if (extension === ".txt") return normalizeText(buffer.toString("utf8"));
  if (extension === ".docx") {
    const result = await mammoth.extractRawText({ buffer });
    return normalizeText(result.value);
  }

  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  try {
    const result = await parser.getText();
    return normalizeText(result.text);
  } finally {
    await parser.destroy();
  }
}

export async function parseResumeFile(filePath: string): Promise<string> {
  const extension = path.extname(filePath).toLowerCase() as SupportedExtension;
  if (![".pdf", ".docx", ".txt"].includes(extension)) {
    throw new Error(`Unsupported resume type: ${extension || "(none)"}`);
  }
  return extractText(await readFile(path.resolve(filePath)), extension);
}
