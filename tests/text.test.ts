import { describe, expect, it } from "vitest";
import { extractSignals, redactPersonalInfo, tokenize } from "../src/text.js";
import { searchCorpus } from "../src/search.js";
import type { ProcessedResume } from "../src/types.js";

describe("text processing", () => {
  it("redacts common contact information", () => {
    const result = redactPersonalInfo(
      "Jane Q. Doe\njane@example.com | +1 (416) 555-1234\nhttps://example.com/me",
    );
    expect(result).not.toContain("Jane Q. Doe");
    expect(result).not.toContain("jane@example.com");
    expect(result).not.toContain("555-1234");
    expect(result).toContain("[NAME]");
    expect(result).toContain("[EMAIL]");
    expect(result).toContain("[PHONE]");
  });

  it("extracts evidence-oriented bullet signals", () => {
    const signals = extractSignals(
      "EXPERIENCE\n• Improved latency by 35%\n• Built an API serving 1000 users",
    );
    expect(signals.bulletCount).toBe(2);
    expect(signals.quantifiedBulletRatio).toBe(1);
    expect(signals.actionVerbRatio).toBe(1);
    expect(signals.detectedSections).toContain("experience");
  });

  it("removes common stop words during tokenization", () => {
    expect(tokenize("The engineer built APIs with TypeScript")).toEqual([
      "engineer",
      "built",
      "apis",
      "typescript",
    ]);
  });
});

describe("corpus search", () => {
  const makeResume = (id: string, text: string): ProcessedResume => ({
    id,
    sourceName: `${id}.txt`,
    sourceExtension: ".txt",
    text,
    searchText: text.toLowerCase(),
    signals: extractSignals(text),
    processedAt: "2026-01-01T00:00:00.000Z",
  });

  it("ranks relevant documents first", () => {
    const corpus = [
      makeResume("frontend", "React TypeScript frontend engineer"),
      makeResume("finance", "Financial analyst Excel forecasting"),
    ];
    const results = searchCorpus(corpus, "React TypeScript developer", 2);
    expect(results[0]?.resume.id).toBe("frontend");
  });
});
