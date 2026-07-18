import { readFile } from "node:fs/promises";
import path from "node:path";
import type { ProcessedResume, SearchResult } from "./types.js";
import { tokenize } from "./text.js";

export async function loadCorpus(
  corpusPath = "data/processed/corpus.jsonl",
): Promise<ProcessedResume[]> {
  const content = await readFile(path.resolve(corpusPath), "utf8");
  return content
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as ProcessedResume);
}

function termCounts(tokens: string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const token of tokens) counts.set(token, (counts.get(token) ?? 0) + 1);
  return counts;
}

export function searchCorpus(
  corpus: ProcessedResume[],
  query: string,
  limit = 8,
): SearchResult[] {
  const queryTerms = [...new Set(tokenize(query))];
  if (!queryTerms.length) return [];

  const documents = corpus.map((resume) => {
    const tokens = tokenize(resume.searchText);
    return { resume, tokens, counts: termCounts(tokens) };
  });
  const averageLength =
    documents.reduce((total, document) => total + document.tokens.length, 0) /
    Math.max(documents.length, 1);
  const documentFrequency = new Map<string, number>();
  for (const term of queryTerms) {
    documentFrequency.set(
      term,
      documents.filter((document) => document.counts.has(term)).length,
    );
  }

  const k1 = 1.2;
  const b = 0.75;
  return documents
    .map(({ resume, tokens, counts }) => {
      let score = 0;
      const matchedTerms: string[] = [];
      for (const term of queryTerms) {
        const frequency = counts.get(term) ?? 0;
        if (!frequency) continue;
        matchedTerms.push(term);
        const containing = documentFrequency.get(term) ?? 0;
        const idf = Math.log(1 + (documents.length - containing + 0.5) / (containing + 0.5));
        const normalizedFrequency =
          (frequency * (k1 + 1)) /
          (frequency + k1 * (1 - b + b * (tokens.length / Math.max(averageLength, 1))));
        score += idf * normalizedFrequency;
      }

      // A small tie-breaker favors resumes with evidence-oriented bullets.
      score +=
        0.15 * resume.signals.quantifiedBulletRatio +
        0.1 * resume.signals.actionVerbRatio;
      return { score, resume, matchedTerms };
    })
    .filter((result) => result.matchedTerms.length > 0)
    .sort((left, right) => right.score - left.score)
    .slice(0, Math.max(1, limit));
}

export function excerpt(text: string, query: string, maxLength = 600): string {
  const lower = text.toLowerCase();
  const firstMatch = tokenize(query)
    .map((term) => lower.indexOf(term))
    .filter((index) => index >= 0)
    .sort((a, b) => a - b)[0] ?? 0;
  const start = Math.max(0, firstMatch - Math.floor(maxLength / 3));
  const value = text.slice(start, start + maxLength).trim();
  return `${start > 0 ? "…" : ""}${value}${start + maxLength < text.length ? "…" : ""}`;
}
