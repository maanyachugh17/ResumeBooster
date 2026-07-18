#!/usr/bin/env node
import "dotenv/config";
import { readFile } from "node:fs/promises";
import { Command } from "commander";
import { ingestArchive } from "./ingest.js";
import { optimizeResume } from "./optimize.js";
import { excerpt, loadCorpus, searchCorpus } from "./search.js";
import type { LlmProvider } from "./llm.js";

const program = new Command()
  .name("resume-booster")
  .description("Local-first resume corpus retrieval and grounded optimization")
  .version("0.1.0");

program
  .command("ingest")
  .description("Parse and redact resumes from a ZIP archive")
  .argument("<archive>", "Path to the ZIP archive")
  .option("-o, --output <directory>", "Output directory", "data/processed")
  .option("--keep-names", "Keep source filenames in local metadata", false)
  .action(async (archive: string, options: { output: string; keepNames: boolean }) => {
    const manifest = await ingestArchive({
      archivePath: archive,
      outputDirectory: options.output,
      keepNames: options.keepNames,
    });
    console.log(
      `Ingestion complete: ${manifest.processed} processed, ` +
        `${manifest.skipped} skipped, ${manifest.failed} failed.`,
    );
    console.log(`Manifest: ${options.output}/manifest.json`);
  });

program
  .command("search")
  .description("Find relevant resumes without sending data externally")
  .argument("[query]", "Role, skills, or search text")
  .option("--jd <file>", "Use a job-description text file as the query")
  .option("-c, --corpus <file>", "Corpus JSONL path", "data/processed/corpus.jsonl")
  .option("-n, --limit <number>", "Number of results", "8")
  .action(
    async (
      query: string | undefined,
      options: { jd?: string; corpus: string; limit: string },
    ) => {
      const searchQuery = options.jd ? await readFile(options.jd, "utf8") : query;
      if (!searchQuery) throw new Error("Provide a query or --jd <file>.");
      const results = searchCorpus(
        await loadCorpus(options.corpus),
        searchQuery,
        Number.parseInt(options.limit, 10),
      );
      for (const [index, result] of results.entries()) {
        console.log(
          `\n${index + 1}. ${result.resume.id} | score ${result.score.toFixed(2)} | ` +
            `${result.matchedTerms.slice(0, 12).join(", ")}`,
        );
        console.log(excerpt(result.resume.text, searchQuery, 350).replace(/\n+/g, " "));
      }
    },
  );

program
  .command("optimize")
  .description("Optimize a resume using retrieved corpus examples")
  .requiredOption("-r, --resume <file>", "Candidate resume (PDF, DOCX, or TXT)")
  .option("-j, --jd <file>", "Job description text file (omit with --general)")
  .option("--general", "Optimize for general SWE/AI positioning without a JD", false)
  .option("-c, --corpus <file>", "Corpus JSONL path", "data/processed/corpus.jsonl")
  .option("-o, --output <directory>", "Output directory", "data/output")
  .option("-m, --model <model>", "Model override")
  .option("-p, --provider <provider>", "LLM provider: gemini | openai")
  .option("-n, --examples <number>", "Corpus examples to retrieve", "6")
  .option(
    "--allow-external",
    "Confirm permission to send candidate data and redacted excerpts to an external LLM",
    false,
  )
  .action(
    async (options: {
      resume: string;
      jd?: string;
      general: boolean;
      corpus: string;
      output: string;
      model?: string;
      provider?: string;
      examples: string;
      allowExternal: boolean;
    }) => {
      if (!options.general && !options.jd) {
        throw new Error("Provide --jd <file> or use --general.");
      }
      const provider = options.provider as LlmProvider | undefined;
      if (provider && provider !== "gemini" && provider !== "openai") {
        throw new Error("Provider must be gemini or openai.");
      }
      const outputPath = await optimizeResume({
        resumePath: options.resume,
        jobDescriptionPath: options.jd,
        corpusPath: options.corpus,
        outputDirectory: options.output,
        model: options.model,
        provider,
        examples: Number.parseInt(options.examples, 10),
        allowExternal: options.allowExternal,
        general: options.general,
      });
      console.log(`Optimized resume: ${outputPath}`);
    },
  );

program.parseAsync().catch((error: unknown) => {
  console.error(error instanceof Error ? `Error: ${error.message}` : error);
  process.exitCode = 1;
});
