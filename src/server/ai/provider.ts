import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import type { AIKind } from "@/generated/prisma/enums";
import { db } from "../db";

/**
 * The only place that talks to Claude. Callers always have a rule-based answer ready:
 * a missing key, a refusal, a timeout or an outage returns null, never an error page.
 */
export const AI_MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-6";

export function aiConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

let client: Anthropic | undefined;
export function claude(): Anthropic {
  client ??= new Anthropic({ timeout: 60_000, maxRetries: 1 });
  return client;
}

/** On a safety decline the API retries on another model inside the same call. Haiku does not support this. */
export function fallbackParams() {
  return AI_MODEL.includes("haiku") ? {} : { betas: ["server-side-fallback-2026-07-01" as const], fallbacks: "default" as const };
}

export function logAiError(where: string, error: unknown) {
  if (error instanceof Anthropic.AuthenticationError) console.error(`[ai] ${where}: the API key was rejected`);
  else if (error instanceof Anthropic.RateLimitError) console.error(`[ai] ${where}: rate limited`);
  else if (error instanceof Anthropic.APIError) console.error(`[ai] ${where}: API error ${error.status ?? ""}`);
  else console.error(`[ai] ${where}:`, error instanceof Error ? error.message : "unknown error");
}

/** Structured output, validated against the schema. Returns null when Claude is unavailable or declines. */
export async function askStructured<S extends z.ZodType>(options: { where: string; system: string; prompt: string; schema: S; effort?: "low" | "medium" }) {
  if (!aiConfigured()) return null;
  try {
    const response = await claude().beta.messages.parse({
      model: AI_MODEL,
      max_tokens: 16_000,
      system: options.system,
      messages: [{ role: "user", content: options.prompt }],
      output_config: { effort: options.effort ?? "medium", format: betaZodOutputFormat(options.schema) },
      ...fallbackParams(),
    });
    if (response.stop_reason !== "end_turn" || !response.parsed_output) return null;
    return {
      output: options.schema.parse(response.parsed_output) as z.output<S>,
      model: response.model,
      usage: { inputTokens: response.usage.input_tokens, outputTokens: response.usage.output_tokens },
    };
  } catch (error) {
    logAiError(options.where, error);
    return null;
  }
}

export async function recordInteraction(data: {
  userId: string; kind: AIKind; prompt: string; response: string; provider: "claude" | "rules";
  model?: string; inputTokens?: number; outputTokens?: number; latencyMs: number; conversationId?: string;
}) {
  return db.aIInteraction.create({ data: { ...data, prompt: data.prompt.slice(0, 8000) } });
}
