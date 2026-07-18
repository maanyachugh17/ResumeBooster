import { createHash } from "node:crypto";
import type { ResumeSignals } from "./types.js";

const SECTION_ALIASES: Record<string, string[]> = {
  summary: ["summary", "professional summary", "profile", "objective"],
  experience: ["experience", "work experience", "professional experience", "employment"],
  education: ["education", "academic background"],
  skills: ["skills", "technical skills", "core competencies", "technologies"],
  projects: ["projects", "personal projects", "selected projects"],
  certifications: ["certifications", "licenses", "certificates"],
};

const ACTION_VERBS = new Set([
  "achieved", "automated", "built", "created", "delivered", "designed",
  "developed", "drove", "enhanced", "established", "generated", "grew",
  "implemented", "improved", "increased", "launched", "led", "managed",
  "optimized", "reduced", "saved", "scaled", "streamlined", "transformed",
]);

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "has",
  "have", "in", "is", "it", "of", "on", "or", "that", "the", "this", "to",
  "was", "were", "will", "with", "you", "your",
]);

export function stableId(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 16);
}

export function normalizeText(input: string): string {
  return input
    .replace(/\r\n?/g, "\n")
    .replace(/[\u00a0\u2000-\u200b]/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function redactPersonalInfo(input: string): string {
  const lines = normalizeText(input).split("\n");
  let firstContentRedacted = false;

  const redacted = lines.map((line) => {
    let value = line
      .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[EMAIL]")
      .replace(/(?:\+?\d[\d\s().-]{7,}\d)/g, "[PHONE]")
      .replace(/\bhttps?:\/\/\S+|\bwww\.\S+/gi, "[URL]")
      .replace(/\b(?:linkedin\.com|github\.com)\/\S+/gi, "[PROFILE]");

    if (
      !firstContentRedacted &&
      /^[A-Za-zÀ-ÿ.' -]{3,50}$/.test(value.trim()) &&
      value.trim().split(/\s+/).length <= 5
    ) {
      value = "[NAME]";
      firstContentRedacted = true;
    } else if (value.trim()) {
      firstContentRedacted = true;
    }
    return value;
  });

  return redacted.join("\n");
}

export function tokenize(input: string): string[] {
  return (input.toLowerCase().match(/[a-z][a-z0-9+#.-]{1,}/g) ?? [])
    .filter((term) => !STOP_WORDS.has(term));
}

export function extractSignals(text: string): ResumeSignals {
  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  const bullets = lines.filter((line) => /^[-•*▪◦–—]/.test(line));
  const detectedSections = Object.entries(SECTION_ALIASES)
    .filter(([, aliases]) => lines.some((line) => aliases.includes(line.toLowerCase().replace(/:$/, ""))))
    .map(([section]) => section);
  const startsWithActionVerb = bullets.filter((bullet) => {
    const firstWord = tokenize(bullet.replace(/^[-•*▪◦–—]\s*/, ""))[0];
    return firstWord ? ACTION_VERBS.has(firstWord) : false;
  }).length;
  const quantified = bullets.filter((bullet) =>
    /(?:\b\d+(?:\.\d+)?%|\$\s?\d+|\b\d+[kmb]\b|\b\d{2,}\b)/i.test(bullet),
  ).length;

  return {
    wordCount: tokenize(text).length,
    bulletCount: bullets.length,
    quantifiedBulletRatio: bullets.length ? quantified / bullets.length : 0,
    actionVerbRatio: bullets.length ? startsWithActionVerb / bullets.length : 0,
    detectedSections,
  };
}
