import { GoogleGenAI } from "@google/genai";
import OpenAI from "openai";

export type LlmProvider = "gemini" | "openai";

export interface LlmGenerateOptions {
  system: string;
  prompt: string;
  model?: string;
  provider?: LlmProvider;
}

function resolveProvider(preferred?: LlmProvider): LlmProvider {
  if (preferred) return preferred;
  const env = (process.env.LLM_PROVIDER ?? "").toLowerCase();
  if (env === "openai" || env === "gemini") return env;
  if (process.env.GEMINI_API_KEY) return "gemini";
  if (process.env.OPENAI_API_KEY) return "openai";
  throw new Error(
    "No LLM API key found. Add GEMINI_API_KEY or OPENAI_API_KEY to .env (not .env.example).",
  );
}

async function generateWithGemini(system: string, prompt: string, model?: string): Promise<{
  text: string;
  model: string;
  provider: LlmProvider;
}> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is missing in .env");
  const resolvedModel = model ?? process.env.GEMINI_MODEL ?? "gemini-3.5-flash";
  const client = new GoogleGenAI({ apiKey });
  const response = await client.models.generateContent({
    model: resolvedModel,
    contents: prompt,
    config: {
      systemInstruction: system,
      temperature: 0.3,
    },
  });
  const text = response.text?.trim();
  if (!text) throw new Error("Gemini returned an empty response.");
  return { text, model: resolvedModel, provider: "gemini" };
}

async function generateWithOpenAI(system: string, prompt: string, model?: string): Promise<{
  text: string;
  model: string;
  provider: LlmProvider;
}> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("OPENAI_API_KEY is missing in .env");
  const resolvedModel = model ?? process.env.OPENAI_MODEL ?? "gpt-4.1-mini";
  const client = new OpenAI({ apiKey });
  const response = await client.responses.create({
    model: resolvedModel,
    instructions: system,
    input: prompt,
  });
  const text = response.output_text.trim();
  if (!text) throw new Error("OpenAI returned an empty response.");
  return { text, model: resolvedModel, provider: "openai" };
}

export async function generateText(options: LlmGenerateOptions): Promise<{
  text: string;
  model: string;
  provider: LlmProvider;
}> {
  const provider = resolveProvider(options.provider);
  if (provider === "gemini") {
    return generateWithGemini(options.system, options.prompt, options.model);
  }
  return generateWithOpenAI(options.system, options.prompt, options.model);
}
