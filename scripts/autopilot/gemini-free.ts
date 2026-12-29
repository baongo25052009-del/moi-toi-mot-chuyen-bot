// Shared 0-VND Gemini Free API client with live model auto-discovery.
// Prioritizes verified 2026 free-tier models (gemini-4-hydrogen, gemini-3.8-flash, etc.)
// and dynamically queries /v1beta/models whenever static candidates 404/429 so the
// autonomous agent never breaks when Google rotates Gemini model versions.

export const PRIORITY_GEMINI_MODELS = [
  "gemini-4-hydrogen",
  "gemini-2.5-flash",
  "gemini-flash-latest",
  "gemini-3-flash-preview",
  "gemini-3.8-flash",
  "gemini-2.5-pro",
  "gemini-flash-lite-latest",
  "gemini-3.5-flash-lite",
] as const;

const UNUSABLE_MODEL_RE = /(embedding|imagen|veo|tts|aqa|lyria|robotics|computer-use|deep-research|audio|live|bison|gecko|learnlm)/i;

const deadModels = new Set<string>();
const slowModels = new Set<string>();
let lastWorkingModel: string | null = null;
let discoveredCache: string[] | null = null;

function rankDiscoveredModel(name: string): number {
  const n = name.toLowerCase();
  if (n.includes("hydrogen")) return 10;
  if (n.includes("2.5-flash") && !n.includes("lite")) return 12;
  if (n.includes("flash-latest") && !n.includes("lite")) return 15;
  if (n.includes("pro")) return 18;
  if (n.includes("flash") && !n.includes("lite")) return 22;
  if (n.includes("neon")) return 30;
  if (n.includes("flash-lite-latest")) return 38;
  if (n.includes("flash-lite")) return 44;
  if (n.includes("carbon")) return 60;
  if (n.includes("gemma")) return 80;
  return 70;
}

/** Queries /v1beta/models once per process to auto-discover live generateContent models on this API key. */
export async function discoverLiveGeminiModels(apiKey: string): Promise<string[]> {
  if (discoveredCache) return discoveredCache;
  try {
    const resp = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=100", {
      headers: { "x-goog-api-key": apiKey },
      signal: AbortSignal.timeout(15_000),
    });
    if (!resp.ok) {
      discoveredCache = [];
      return [];
    }
    const data = (await resp.json()) as {
      models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
    };
    const found = (data.models ?? [])
      .filter((m) => m.name && (m.supportedGenerationMethods ?? []).includes("generateContent"))
      .map((m) => String(m.name).replace(/^models\//, ""))
      .filter((name) => !UNUSABLE_MODEL_RE.test(name))
      .sort((a, b) => rankDiscoveredModel(a) - rankDiscoveredModel(b) || b.localeCompare(a));
    discoveredCache = [...new Set(found)];
    return discoveredCache;
  } catch {
    discoveredCache = [];
    return [];
  }
}

export type GeminiPart =
  | { text: string }
  | { inline_data: { mime_type: string; data: string } };

export type GeminiCallOptions = {
  apiKey: string;
  contents: Array<{ role?: string; parts: GeminiPart[] }>;
  systemInstruction?: string;
  responseMimeType?: string;
  temperature?: number;
  timeoutMs?: number;
  log?: (msg: string) => void;
};

/** Calls Gemini generateContent across prioritized + auto-discovered live free-tier models. */
export async function callGeminiGenerateContent(
  opts: GeminiCallOptions,
): Promise<{ model: string; text: string }> {
  const {
    apiKey,
    contents,
    systemInstruction,
    responseMimeType = "application/json",
    temperature = 0.85,
    timeoutMs = 45_000,
    log = () => {},
  } = opts;

  const envPreferred = process.env.GEMINI_MODEL?.trim();
  const initialCandidates = [
    ...(lastWorkingModel ? [lastWorkingModel] : []),
    ...(envPreferred ? [envPreferred] : []),
    ...PRIORITY_GEMINI_MODELS,
  ];

  const payload: Record<string, unknown> = {
    contents,
    generationConfig: {
      ...(responseMimeType ? { responseMimeType } : {}),
      temperature,
    },
  };
  if (systemInstruction) {
    payload.system_instruction = { parts: [{ text: systemInstruction }] };
  }

  let lastErr = "unknown";
  const tried = new Set<string>();

  const tryList = async (models: string[], allowSlow = false): Promise<{ model: string; text: string } | null> => {
    for (const model of models) {
      if (!model || tried.has(model) || deadModels.has(model) || (!allowSlow && slowModels.has(model))) continue;
      tried.add(model);
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
      try {
        const resp = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(Math.min(timeoutMs, 52_000)),
        });
        if (!resp.ok) {
          const body = (await resp.text()).replaceAll(apiKey, "[REDACTED]").slice(0, 260);
          lastErr = `${model} (${resp.status}): ${body}`;
          log(`⚠️ Gemini ${model}: HTTP ${resp.status}`);
          if (resp.status === 404 || (resp.status === 429 && /limit:\s*0/i.test(body))) {
            deadModels.add(model);
          } else if (resp.status === 503 || resp.status === 429) {
            slowModels.add(model);
          }
          continue;
        }
        const json = (await resp.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
        if (text.trim()) {
          lastWorkingModel = model;
          slowModels.delete(model);
          return { model, text };
        }
        lastErr = `${model}: empty response`;
        log(`⚠️ Gemini ${model}: empty response`);
      } catch (e) {
        lastErr = `${model}: ${String(e).replaceAll(apiKey, "[REDACTED]").slice(0, 220)}`;
        log(`⚠️ Gemini ${model} error/timeout: ${lastErr}`);
        slowModels.add(model);
      }
    }
    return null;
  };

  // Round 1: sticky lastWorkingModel + verified priority models (skips recently 503/timed-out models)
  const hit1 = await tryList(initialCandidates, false);
  if (hit1) return hit1;

  // Round 2: dynamic auto-discovery via /v1beta/models so model deprecations never break CI
  const discovered = await discoverLiveGeminiModels(apiKey);
  if (discovered.length) {
    log(`🔎 Gemini auto-discovered ${discovered.length} live models: ${discovered.slice(0, 6).join(", ")}`);
    const hit2 = await tryList(discovered, false);
    if (hit2) return hit2;
  }

  // Round 3: retry previously busy/slow models once before giving up
  const hit3 = await tryList(initialCandidates, true);
  if (hit3) return hit3;

  throw new Error(`Gemini Free API failed: ${lastErr}`);
}
