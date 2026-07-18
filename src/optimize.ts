import path from "node:path";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { extractSignals, tokenize } from "./text.js";
import { parseResumeFile } from "./parser.js";
import { excerpt, loadCorpus, searchCorpus } from "./search.js";
import { generateText, type LlmProvider } from "./llm.js";

export interface OptimizeOptions {
  resumePath: string;
  jobDescriptionPath?: string;
  corpusPath?: string;
  outputDirectory?: string;
  model?: string;
  provider?: LlmProvider;
  allowExternal: boolean;
  examples?: number;
  general?: boolean;
}

function keywordCoverage(text: string, jobDescription: string): number {
  const desired = [...new Set(tokenize(jobDescription))];
  const present = new Set(tokenize(text));
  return desired.length
    ? desired.filter((term) => present.has(term)).length / desired.length
    : 0;
}

const SYSTEM_PROMPT =
  "You are a precise resume editor. Never invent or infer employers, dates, titles, " +
  "skills, metrics, credentials, or accomplishments. Preserve facts from the candidate's " +
  "resume. Use corpus examples only for writing patterns, never as factual sources. " +
  "If a metric would help but is absent, add a clearly marked [ADD METRIC] placeholder. " +
  "Keep the resume to one page worth of content. Prefer strong action verbs and quantified outcomes.";

export async function optimizeResume(options: OptimizeOptions): Promise<string> {
  if (!options.allowExternal) {
    throw new Error(
      "Optimization sends your resume and redacted corpus excerpts to an external LLM. " +
        "Re-run with --allow-external after confirming you have permission.",
    );
  }

  const general = options.general || !options.jobDescriptionPath;
  if (!general && !options.jobDescriptionPath) {
    throw new Error("Provide --jd <file> or use --general for no job description.");
  }

  const [resumeText, jobDescription, corpus] = await Promise.all([
    parseResumeFile(options.resumePath),
    options.jobDescriptionPath
      ? readFile(path.resolve(options.jobDescriptionPath), "utf8")
      : Promise.resolve(
          "General software engineering / AI internship and new-grad SWE positioning. " +
            "Emphasize production impact, quantified outcomes, RAG/AI systems, and clear SWE framing.",
        ),
    loadCorpus(options.corpusPath),
  ]);

  const examples = searchCorpus(
    corpus,
    `${jobDescription}\n${resumeText}`,
    options.examples ?? 6,
  );
  if (!examples.length) {
    throw new Error("No relevant corpus examples were found. Run ingest first.");
  }

  const exemplarText = examples
    .map(
      (result, index) =>
        `EXAMPLE ${index + 1} (score ${result.score.toFixed(2)}; use style only):\n` +
        excerpt(result.resume.text, jobDescription, 1800),
    )
    .join("\n\n");

  const modeLabel = general ? "general competitive positioning" : "the job description";
  const prompt = `Optimize the candidate resume for ${modeLabel}.

Return Markdown with exactly these sections:
# Optimized Resume
# Change Summary
# Missing Evidence

In Missing Evidence, list important claims/metrics that would strengthen the resume but are not present in the source (use [ADD METRIC] style guidance). Do not invent values.

${general ? "TARGET POSITIONING" : "JOB DESCRIPTION"}:
${jobDescription}

CANDIDATE RESUME:
${resumeText}

REDACTED CORPUS EXAMPLES:
${exemplarText}`;

  const { text: optimized, model, provider } = await generateText({
    system: SYSTEM_PROMPT,
    prompt,
    model: options.model,
    provider: options.provider,
  });

  const outputDirectory = path.resolve(options.outputDirectory ?? "data/output");
  await mkdir(outputDirectory, { recursive: true });
  const outputPath = path.join(outputDirectory, "optimized-resume.md");
  await writeFile(outputPath, `${optimized}\n`);

  const report = {
    generatedAt: new Date().toISOString(),
    mode: general ? "general" : "job-targeted",
    provider,
    model,
    examplesUsed: examples.map((result) => ({
      id: result.resume.id,
      score: Number(result.score.toFixed(3)),
      matchedTerms: result.matchedTerms,
    })),
    before: {
      keywordCoverage: keywordCoverage(resumeText, jobDescription),
      signals: extractSignals(resumeText),
    },
    after: {
      keywordCoverage: keywordCoverage(optimized, jobDescription),
      signals: extractSignals(optimized),
    },
    warning:
      "Review every claim before using the resume. [ADD METRIC] placeholders must be filled with real numbers only.",
  };
  await writeFile(
    path.join(outputDirectory, "optimization-report.json"),
    `${JSON.stringify(report, null, 2)}\n`,
  );
  return outputPath;
}
