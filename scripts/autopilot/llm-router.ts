#!/usr/bin/env tsx
// v43 Adaptive Free-LLM Router, Circuit Breaker & JSON Self-Repair Brain (0-VND)
// Replaces blind fixed-order waterfall calls with a smart router that:
//   1. Tracks per-provider success rate, EWMA latency, and consecutive errors in `state/llm-brain-stats.json`.
//   2. Automatically cools down flaky/rate-limited providers (10m circuit breaker) so CI never stalls.
//   3. Ranks providers dynamically by task tier (`reasoning` | `creative` | `coding` | `fast`).
//   4. Repairs malformed/markdown-wrapped/trailing-comma/truncated LLM JSON before wasting a retry.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { callGeminiGenerateContent } from "./gemini-free";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const STATS_PATH = path.join(REPO_ROOT, "state", "llm-brain-stats.json");

export type LlmTaskTier = "reasoning" | "creative" | "coding" | "fast";

export type ProviderStat = {
  calls: number;
  successes: number;
  failures: number;
  consecutiveFailures: number;
  avgLatencyMs: number;
  lastError?: string;
  lastSuccessAt?: string;
  cooldownUntil?: string;
};

export type LlmBrainStats = {
  version: string;
  updatedAt: string;
  providers: Record<string, ProviderStat>;
};

const COOLDOWN_MS = 10 * 60 * 1000;
const DEFAULT_PRIOR_MS: Record<string, number> = {
  gemini: 3200,
  groq: 2400,
  openrouter: 6500,
  ollama: 9000,
};

export function loadLlmBrainStats(): LlmBrainStats {
  try {
    if (fs.existsSync(STATS_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(STATS_PATH, "utf8")) as LlmBrainStats;
      if (parsed && typeof parsed.providers === "object") return parsed;
    }
  } catch {
    // reset cleanly on corrupt stats file
  }
  return { version: "v43", updatedAt: new Date().toISOString(), providers: {} };
}

export function saveLlmBrainStats(stats: LlmBrainStats): void {
  try {
    stats.updatedAt = new Date().toISOString();
    fs.mkdirSync(path.dirname(STATS_PATH), { recursive: true });
    fs.writeFileSync(STATS_PATH, JSON.stringify(stats, null, 2) + "\n", "utf8");
  } catch {
    // non-fatal telemetry write
  }
}

export function recordProviderOutcome(
  stats: LlmBrainStats,
  providerKey: string,
  ok: boolean,
  latencyMs: number,
  errorMsg?: string,
  nowMs = Date.now(),
): void {
  const prev: ProviderStat = stats.providers[providerKey] ?? {
    calls: 0,
    successes: 0,
    failures: 0,
    consecutiveFailures: 0,
    avgLatencyMs: DEFAULT_PRIOR_MS[providerKey] ?? 4500,
  };
  prev.calls += 1;
  const clampedLatency = Math.max(50, Math.min(180_000, Math.round(latencyMs)));
  if (ok) {
    prev.successes += 1;
    prev.consecutiveFailures = 0;
    prev.avgLatencyMs = Math.round(prev.avgLatencyMs * 0.7 + clampedLatency * 0.3);
    prev.lastSuccessAt = new Date(nowMs).toISOString();
    delete prev.cooldownUntil;
    delete prev.lastError;
  } else {
    prev.failures += 1;
    prev.consecutiveFailures += 1;
    prev.lastError = (errorMsg ?? "failed").slice(0, 180);
    if (prev.consecutiveFailures >= 2) {
      prev.cooldownUntil = new Date(nowMs + COOLDOWN_MS).toISOString();
    }
  }
  stats.providers[providerKey] = prev;
}

export function rankProviders(
  available: string[],
  stats: LlmBrainStats,
  tier: LlmTaskTier = "creative",
  nowMs = Date.now(),
): string[] {
  const tierBonus: Record<LlmTaskTier, Record<string, number>> = {
    creative: { gemini: 18, groq: 12, openrouter: 6, ollama: 2 },
    reasoning: { gemini: 20, groq: 14, openrouter: 10, ollama: 4 },
    coding: { gemini: 18, openrouter: 14, groq: 12, ollama: 6 },
    fast: { groq: 20, gemini: 16, openrouter: 6, ollama: 2 },
  };
  const scored = available.map((p) => {
    const s = stats.providers[p];
    const inCooldown = s?.cooldownUntil ? new Date(s.cooldownUntil).getTime() > nowMs : false;
    const total = s?.calls ?? 0;
    const sr = total > 0 ? (s.successes + 1) / (total + 2) : 0.75; // Laplace smoothing
    const lat = s?.avgLatencyMs ?? DEFAULT_PRIOR_MS[p] ?? 4500;
    const latPenalty = Math.min(18, lat / 1500);
    const score = (tierBonus[tier]?.[p] ?? 5) + sr * 40 - latPenalty - (inCooldown ? 100 : 0);
    return { p, score, inCooldown };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.map((x) => x.p);
}

/** Robustly extracts and auto-repairs common LLM JSON flaws (fences, smart quotes, trailing commas, unclosed braces). */
export function parseOrRepairJson<T = Record<string, unknown>>(raw: string): T {
  const cleaned = String(raw ?? "")
    .replace(/^\uFEFF/, "")
    .replace(/```(?:json)?/gi, "")
    .replace(/```/g, "")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .trim();

  const tryParse = (s: string): T | null => {
    try {
      return JSON.parse(s) as T;
    } catch {
      return null;
    }
  };

  const direct = tryParse(cleaned);
  if (direct !== null) return direct;

  const firstObj = cleaned.indexOf("{");
  const lastObj = cleaned.lastIndexOf("}");
  if (firstObj >= 0) {
    let slice = lastObj > firstObj ? cleaned.slice(firstObj, lastObj + 1) : cleaned.slice(firstObj);
    // Remove trailing commas before } or ]
    slice = slice.replace(/,\s*([}\]])/g, "$1");
    const fixed1 = tryParse(slice);
    if (fixed1 !== null) return fixed1;

    // Balance truncated braces/brackets (common on free-tier output cutoffs)
    let braces = 0;
    let brackets = 0;
    let inStr = false;
    let esc = false;
    for (const ch of slice) {
      if (esc) {
        esc = false;
        continue;
      }
      if (ch === "\\") {
        esc = true;
        continue;
      }
      if (ch === '"') inStr = !inStr;
      if (inStr) continue;
      if (ch === "{") braces++;
      else if (ch === "}") braces--;
      else if (ch === "[") brackets++;
      else if (ch === "]") brackets--;
    }
    if (inStr) slice += '"';
    slice = slice.replace(/,\s*$/, "");
    while (brackets > 0) {
      slice += "]";
      brackets--;
    }
    while (braces > 0) {
      slice += "}";
      braces--;
    }
    slice = slice.replace(/,\s*([}\]])/g, "$1");
    const fixed2 = tryParse(slice);
    if (fixed2 !== null) return fixed2;
  }

  throw new Error("LLM response did not contain a valid/repairable JSON object");
}

export async function callSmartFreeLlm(opts: {
  systemPrompt: string;
  userPrompt: string;
  tier?: LlmTaskTier;
  temperature?: number;
  timeoutMs?: number;
  requireJson?: boolean;
}): Promise<{ provider: string; text: string; latencyMs: number } | null> {
  const tier = opts.tier ?? "creative";
  const temperature = opts.temperature ?? 0.72;
  const timeoutMs = opts.timeoutMs ?? 60_000;
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const groqKey = process.env.GROQ_API_KEY?.trim();
  const openRouterKey = process.env.OPENROUTER_API_KEY?.trim();
  const ollamaUrl = process.env.OLLAMA_URL?.trim();

  const available: string[] = [];
  if (geminiKey) available.push("gemini");
  if (groqKey) available.push("groq");
  if (openRouterKey) available.push("openrouter");
  if (ollamaUrl) available.push("ollama");
  if (available.length === 0) return null;

  const stats = loadLlmBrainStats();
  const order = rankProviders(available, stats, tier);

  for (const key of order) {
    const t0 = Date.now();
    try {
      if (key === "gemini" && geminiKey) {
        const res = await callGeminiGenerateContent({
          apiKey: geminiKey,
          systemInstruction: opts.systemPrompt,
          contents: [{ role: "user", parts: [{ text: opts.userPrompt }] }],
          responseMimeType: opts.requireJson === false ? "text/plain" : "application/json",
          temperature,
          timeoutMs,
        });
        const lat = Date.now() - t0;
        recordProviderOutcome(stats, "gemini", true, lat);
        saveLlmBrainStats(stats);
        return { provider: `gemini-free:${res.model}`, text: res.text, latencyMs: lat };
      }

      if (key === "groq" && groqKey) {
        const resp = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: { Authorization: `Bearer ${groqKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            model: tier === "fast" ? "llama-3.1-8b-instant" : "llama-3.3-70b-versatile",
            temperature,
            ...(opts.requireJson === false ? {} : { response_format: { type: "json_object" } }),
            messages: [
              { role: "system", content: opts.systemPrompt },
              { role: "user", content: opts.userPrompt },
            ],
          }),
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const j = (await resp.json()) as { choices?: Array<{ message?: { content?: string } }> };
        const txt = j.choices?.[0]?.message?.content ?? "";
        if (!txt.trim()) throw new Error("empty response");
        const lat = Date.now() - t0;
        recordProviderOutcome(stats, "groq", true, lat);
        saveLlmBrainStats(stats);
        return { provider: "groq-free:llama-3.3-70b", text: txt, latencyMs: lat };
      }

      if (key === "openrouter" && openRouterKey) {
        const models =
          tier === "coding"
            ? ["qwen/qwen3-coder:free", "meta-llama/llama-3.3-70b-instruct:free", "qwen/qwen3-32b:free"]
            : ["meta-llama/llama-3.3-70b-instruct:free", "google/gemini-2.0-flash-exp:free", "qwen/qwen3-32b:free"];
        let lastErr = "no openrouter free hit";
        for (const model of models) {
          try {
            const resp = await fetch("https://openrouter.ai/api/v1/chat/completions", {
              method: "POST",
              headers: {
                Authorization: `Bearer ${openRouterKey}`,
                "Content-Type": "application/json",
                "HTTP-Referer": "https://github.com/baongo25052009-del/moi-toi-mot-chuyen-bot",
                "X-Title": "MoiToiMotChuyen-Brain-v43",
              },
              body: JSON.stringify({
                model,
                temperature,
                messages: [
                  { role: "system", content: opts.systemPrompt },
                  { role: "user", content: opts.userPrompt },
                ],
              }),
              signal: AbortSignal.timeout(timeoutMs),
            });
            if (!resp.ok) {
              lastErr = `${model}: HTTP ${resp.status}`;
              continue;
            }
            const j = (await resp.json()) as { choices?: Array<{ message?: { content?: string } }> };
            const txt = j.choices?.[0]?.message?.content ?? "";
            if (txt.trim()) {
              const lat = Date.now() - t0;
              recordProviderOutcome(stats, "openrouter", true, lat);
              saveLlmBrainStats(stats);
              return { provider: `openrouter-free:${model}`, text: txt, latencyMs: lat };
            }
          } catch (e) {
            lastErr = String(e).slice(0, 140);
          }
        }
        throw new Error(lastErr);
      }

      if (key === "ollama" && ollamaUrl) {
        const model = process.env.OLLAMA_MODEL?.trim() || "qwen2.5:7b-instruct";
        const resp = await fetch(`${ollamaUrl.replace(/\/$/, "")}/api/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model,
            stream: false,
            ...(opts.requireJson === false ? {} : { format: "json" }),
            messages: [
              { role: "system", content: opts.systemPrompt },
              { role: "user", content: opts.userPrompt },
            ],
          }),
          signal: AbortSignal.timeout(120_000),
        });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const j = (await resp.json()) as { message?: { content?: string } };
        const txt = j.message?.content ?? "";
        if (!txt.trim()) throw new Error("empty response");
        const lat = Date.now() - t0;
        recordProviderOutcome(stats, "ollama", true, lat);
        saveLlmBrainStats(stats);
        return { provider: `ollama-local:${model}`, text: txt, latencyMs: lat };
      }
    } catch (e) {
      recordProviderOutcome(stats, key, false, Date.now() - t0, String(e));
      saveLlmBrainStats(stats);
    }
  }
  return null;
}
