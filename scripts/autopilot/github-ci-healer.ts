#!/usr/bin/env tsx
// v42 Autonomous GitHub Actions CI Error Diagnoser & Self-Healer ("AI Tự Sửa Lỗi GitHub")
// 100% 0-VND, zero extra secrets (uses built-in GITHUB_TOKEN inside Actions!), atomic rollback on any failed check.
//
// Capabilities:
//   1. Scans failed runs across the 4 bot workflows (or inspects a specific --run-id=<id>).
//   2. Downloads failed job log text and extracts the real root-cause snippet (FFmpeg, TS, test, Anti-Flaw Shield, OAuth, network).
//   3. Smart triage:
//      - transient (network timeout / 5xx / HF Hub rate limit / runner disconnect) -> auto-rerun failed jobs once!
//      - auth (YouTube OAuth expired/revoked) -> records clear Vietnamese alert (never burns blind reruns).
//      - known_pattern (invalid minterpolate me_mode=epzs, GLB lamp bulb offset, missing trending file) -> instant 0-LLM fix!
//      - code_error (TS error, unit test failure, FFmpeg flag, FX bug) -> runs 3-attempt self-coder loop + tsc + shield + npm test!
//   4. Loop-safe: tracks healed commit SHAs in `state/ci-heal-log.json` and NEVER triggers on itself.
//
// Usage:
//   npx tsx scripts/autopilot/github-ci-healer.ts [--run-id=<id>] [--dry-run] [--no-rerun]

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { runSelfCoderLoop, applyVerifiedPatches, isAllowedPatchPath, type SurgicalPatch } from "./self-coder";
import { healObjectsGlbBulbs } from "./self-heal-video";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const CI_LOG_PATH = path.join(REPO_ROOT, "state", "ci-heal-log.json");

const MONITORED_WORKFLOWS = [
  "daily-youtube-autopilot.yml",
  "autonomous-rd-evolution.yml",
  "render-v25-qa.yml",
  "post-publish-engagement.yml",
  "post-publish-growth.yml",
];

export type CiFailureKind = "transient" | "auth" | "known_pattern" | "code_error" | "unknown";

export type CiDiagnosis = {
  kind: CiFailureKind;
  summary: string;
  targetFiles: string[];
  snippet: string;
  deterministicPatches?: SurgicalPatch[];
  shouldRerun: boolean;
};

export type CiHealEntry = {
  timestamp: string;
  runId: number;
  workflow: string;
  headSha: string;
  kind: CiFailureKind;
  ok: boolean;
  action: "rerun" | "patched" | "alert" | "skipped" | "clean";
  summary: string;
  files?: string[];
};

export function appendCiHealLog(entry: CiHealEntry) {
  try {
    fs.mkdirSync(path.dirname(CI_LOG_PATH), { recursive: true });
    let log: { entries: CiHealEntry[] } = { entries: [] };
    if (fs.existsSync(CI_LOG_PATH)) {
      log = JSON.parse(fs.readFileSync(CI_LOG_PATH, "utf8")) as { entries: CiHealEntry[] };
    }
    log.entries.push(entry);
    log.entries = log.entries.slice(-60);
    fs.writeFileSync(CI_LOG_PATH, JSON.stringify(log, null, 2) + "\n", "utf8");
  } catch {
    // non-fatal audit write
  }
}

export function extractErrorSnippet(rawLog: string): string {
  const lines = rawLog.split(/\r?\n/);
  const hitIndices: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (/(?:##\[error\]|\[chunk-render ERROR\]|ERROR:|TypeError:|SyntaxError:|ReferenceError:|AssertionError|Unable to parse|Invalid argument|error TS\d+|not ok \d+|\bFAIL\s+\[|ANTI-FLAW SHIELD BLOCKED|FULL QA GATE FAILED|VISUAL PIXEL QA FAILED|QA failed after self-healing|ZERO-COST AGENT FAILED|OAuth đã hết hạn|failed with exit code)/i.test(lines[i])) {
      hitIndices.push(i);
    }
  }
  if (hitIndices.length === 0) return lines.slice(-40).join("\n").slice(-2600);
  const picked = new Set<number>();
  for (const idx of hitIndices.slice(-6)) {
    for (let j = Math.max(0, idx - 2); j <= Math.min(lines.length - 1, idx + 4); j++) picked.add(j);
  }
  return [...picked]
    .sort((a, b) => a - b)
    .map((i) => lines[i].replace(/^\S+\s+/, ""))
    .join("\n")
    .slice(-2800);
}

export function extractRepoFilesFromLog(snippet: string): string[] {
  const matches = [...snippet.matchAll(/\b((?:src|scripts|locations|presets)\/[a-zA-Z0-9_/-]+\.(?:ts|tsx|py|json))\b/g)].map(
    (m) => m[1],
  );
  return [...new Set(matches)].slice(0, 4);
}

export function diagnoseCiFailure(rawLog: string): CiDiagnosis {
  const snippet = extractErrorSnippet(rawLog);
  const mentionedFiles = extractRepoFilesFromLog(snippet);

  // 1. OAuth expiry / secret missing (never blind-rerun!)
  if (/(?:YouTube OAuth đã hết hạn|invalid_grant|YT_REFRESH_TOKEN|token has been expired or revoked)/i.test(snippet)) {
    return {
      kind: "auth",
      summary: "Mã đăng nhập YouTube đã hết hạn hoặc bị thu hồi — cần cập nhật lại YT_REFRESH_TOKEN.",
      targetFiles: [],
      snippet,
      shouldRerun: false,
    };
  }

  // 2. Known deterministic FFmpeg minterpolate flag bug (0-LLM instant patch!)
  if (/Unable to parse "me_mode" option value "epzs"|me_mode=epzs/i.test(snippet)) {
    return {
      kind: "known_pattern",
      summary: "Phát hiện lỗi tham số FFmpeg me_mode=epzs -> tự sửa sang me_mode=bilat:me=hexbs.",
      targetFiles: ["scripts/autopilot/chunk-render.ts", "scripts/autopilot/self-heal-video.ts"],
      snippet,
      deterministicPatches: [
        {
          file: "scripts/autopilot/chunk-render.ts",
          mode: "replace",
          target: "me_mode=epzs:mb_size=16:search_param=16",
          replacement: "me_mode=bilat:me=hexbs:mb_size=16:search_param=7",
        },
        {
          file: "scripts/autopilot/self-heal-video.ts",
          mode: "replace",
          target: "me_mode=epzs:mb_size=16:search_param=16",
          replacement: "me_mode=bilat:me=hexbs:mb_size=16:search_param=7",
        },
      ],
      shouldRerun: true,
    };
  }

  // 3. GLB bulb drift detected by Anti-Flaw Shield
  if (/streetlamp_bulb_aligned/i.test(snippet) && /FAIL/i.test(snippet)) {
    return {
      kind: "known_pattern",
      summary: "Phát hiện lệch bóng đèn cột đèn 3D -> tự căn chỉnh theo file .glb gốc.",
      targetFiles: ["locations/_objects.json"],
      snippet,
      shouldRerun: true,
    };
  }

  // 4. Transient runner / network / upstream outage -> safe single rerun!
  if (/(?:ETIMEDOUT|ECONNRESET|EAI_AGAIN|502 Bad Gateway|503 Service Unavailable|504 Gateway|Read timed out|rate limit exceeded|runner has received a shutdown signal|Could not resolve host)/i.test(snippet)) {
    return {
      kind: "transient",
      summary: "Lỗi mạng hoặc máy chủ tạm thời — tự động bấm chạy lại 1 lần.",
      targetFiles: [],
      snippet,
      shouldRerun: true,
    };
  }

  // 5. General code / TS / test / QA / FFmpeg / shader bug -> hand to self-coder 3-attempt loop
  if (/(?:error TS\d+|AssertionError|TypeError:|SyntaxError:|ReferenceError:|\[chunk-render ERROR\]|not ok \d+|# fail [1-9]|Command failed: npm test|EVOLUTION AGENT FAILED|Final evolution verification gate failed|ANTI-FLAW SHIELD BLOCKED|FULL QA GATE FAILED|VISUAL PIXEL QA FAILED|QA failed after self-healing|ZERO-COST AGENT FAILED)/i.test(snippet)) {
    const qaFallback = /(?:EVOLUTION AGENT|evolution-agent)/i.test(snippet)
      ? ["scripts/autopilot/evolution-agent.ts", "scripts/autopilot/graphics-coder.ts", "src/extensions/custom-fx.tsx"]
      : /(?:VISUAL PIXEL QA|visual\.)/i.test(snippet)
        ? ["scripts/qa/visual-pixel-qa.ts", "src/location3d/stage.ts"]
        : /(?:FULL QA GATE|asr\.wer|motion\.sharp|motion\.dead)/i.test(snippet)
          ? ["scripts/qa/full-gate.ts", "src/location3d/stage.ts"]
          : ["scripts/autopilot/chunk-render.ts", "src/extensions/custom-fx.tsx"];
    const allowlistedMentions = mentionedFiles.filter((f) => isAllowedPatchPath(f));
    const safeCandidates = allowlistedMentions.length > 0 ? allowlistedMentions : qaFallback;
    return {
      kind: "code_error",
      summary: `Phát hiện lỗi mã nguồn (${safeCandidates.join(", ")}) -> giao AI tự vá phẫu thuật + kiểm thử.`,
      targetFiles: safeCandidates,
      snippet,
      shouldRerun: true,
    };
  }

  return {
    kind: "unknown",
    summary: "Chưa nhận diện chắc chắn nguyên nhân — ghi lại log để kiểm tra thêm.",
    targetFiles: mentionedFiles,
    snippet,
    shouldRerun: false,
  };
}

async function ghFetch(url: string, token: string, opts: RequestInit = {}): Promise<Response> {
  return fetch(url, {
    ...opts,
    headers: {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(opts.headers ?? {}),
    },
    signal: AbortSignal.timeout(30_000),
  });
}

function getRepoSlug(): string {
  return process.env.GITHUB_REPOSITORY?.trim() || "baongo25052009-del/moi-toi-mot-chuyen-bot";
}

function getAuthToken(): string {
  const envTok = process.env.GITHUB_TOKEN?.trim() || process.env.GH_TOKEN?.trim();
  if (envTok) return envTok;
  try {
    return execFileSync("gh", ["auth", "token"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
}

async function fetchFailedLog(repo: string, runId: number, token: string): Promise<string> {
  // Prefer `gh run view --log-failed` when gh CLI is available (auto-unzips GitHub Actions log archives cleanly!)
  try {
    return execFileSync("gh", ["run", "view", String(runId), "-R", repo, "--log-failed"], {
      encoding: "utf8",
      env: { ...process.env, GH_TOKEN: token || process.env.GH_TOKEN || "" },
      timeout: 45_000,
      maxBuffer: 20 * 1024 * 1024,
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch {
    // Fallback: list jobs & fetch individual job plain-text logs
    try {
      const jr = await ghFetch(`https://api.github.com/repos/${repo}/actions/runs/${runId}/jobs`, token);
      if (!jr.ok) return "";
      const jd = (await jr.json()) as { jobs?: Array<{ id: number; conclusion?: string }> };
      const failedJob = (jd.jobs ?? []).find((j) => j.conclusion === "failure") ?? (jd.jobs ?? [])[0];
      if (!failedJob) return "";
      const lr = await ghFetch(`https://api.github.com/repos/${repo}/actions/jobs/${failedJob.id}/logs`, token);
      if (!lr.ok) return "";
      return await lr.text();
    } catch {
      return "";
    }
  }
}

async function rerunFailedRun(repo: string, runId: number, token: string): Promise<boolean> {
  const resp = await ghFetch(`https://api.github.com/repos/${repo}/actions/runs/${runId}/rerun-failed-jobs`, token, {
    method: "POST",
  });
  return resp.status === 201 || resp.status === 204 || resp.ok;
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const noRerun = args.includes("--no-rerun");
  const explicitRunId = Number(args.find((a) => a.startsWith("--run-id="))?.split("=")[1] ?? "0") || 0;

  const repo = getRepoSlug();
  const token = getAuthToken();
  if (!token) {
    console.log("ℹ️ [CI-Healer] Không có GITHUB_TOKEN — ghi nhận trạng thái sạch.");
    return;
  }

  let alreadyHealed = new Set<string>();
  try {
    if (fs.existsSync(CI_LOG_PATH)) {
      const cur = JSON.parse(fs.readFileSync(CI_LOG_PATH, "utf8")) as { entries?: CiHealEntry[] };
      alreadyHealed = new Set((cur.entries ?? []).filter((e) => e.ok && e.action !== "skipped").map((e) => `${e.runId}:${e.headSha}`));
    }
  } catch {
    // ignore
  }

  type RunItem = { id: number; name?: string; path?: string; head_sha: string; conclusion?: string; html_url?: string };
  let targets: RunItem[] = [];

  if (explicitRunId > 0) {
    const r = await ghFetch(`https://api.github.com/repos/${repo}/actions/runs/${explicitRunId}`, token);
    if (r.ok) {
      const d = (await r.json()) as RunItem;
      targets = [d];
    }
  } else {
    const r = await ghFetch(`https://api.github.com/repos/${repo}/actions/runs?per_page=20&status=completed`, token);
    if (r.ok) {
      const d = (await r.json()) as { workflow_runs?: RunItem[] };
      const all = d.workflow_runs ?? [];
      // Only consider the MOST RECENT completed run of each monitored workflow so old already-fixed failures don't re-trigger!
      const seenWf = new Set<string>();
      for (const run of all) {
        const wfBase = path.basename(run.path ?? "");
        if (!MONITORED_WORKFLOWS.includes(wfBase)) continue;
        if (seenWf.has(wfBase)) continue;
        seenWf.add(wfBase);
        if (run.conclusion === "failure") targets.push(run);
      }
    }
  }

  if (targets.length === 0) {
    console.log("✅ [CI-Healer v42] Mọi quy trình GitHub Actions mới nhất đều XANH — không có lỗi cần sửa!");
    if (!dryRun) {
      appendCiHealLog({
        timestamp: new Date().toISOString(),
        runId: 0,
        workflow: "all",
        headSha: "latest",
        kind: "unknown",
        ok: true,
        action: "clean",
        summary: "Mọi quy trình GitHub Actions mới nhất đều chạy xanh, không có lỗi mới.",
      });
    }
    return;
  }

  for (const run of targets) {
    const wfName = path.basename(run.path ?? "") || run.name || "workflow";
    const key = `${run.id}:${run.head_sha}`;
    if (alreadyHealed.has(key) && explicitRunId === 0) {
      console.log(`⏭️ [CI-Healer] Bỏ qua run ${run.id} (${wfName}) — đã xử lý trước đó.`);
      continue;
    }

    console.log(`\n🔎 [CI-Healer v42] Chẩn đoán run #${run.id} (${wfName}, sha=${run.head_sha.slice(0, 7)})...`);
    const rawLog = await fetchFailedLog(repo, run.id, token);
    const diag = diagnoseCiFailure(rawLog);
    console.log(`   Loại lỗi: ${diag.kind} | ${diag.summary}`);

    if (dryRun) {
      console.log(`   [DRY-RUN] Snippet:\n${diag.snippet.slice(0, 600)}`);
      continue;
    }

    if (diag.kind === "auth" || diag.kind === "unknown") {
      appendCiHealLog({
        timestamp: new Date().toISOString(),
        runId: run.id,
        workflow: wfName,
        headSha: run.head_sha,
        kind: diag.kind,
        ok: false,
        action: "alert",
        summary: diag.summary,
      });
      continue;
    }

    if (diag.kind === "transient") {
      const ok = !noRerun ? await rerunFailedRun(repo, run.id, token) : false;
      appendCiHealLog({
        timestamp: new Date().toISOString(),
        runId: run.id,
        workflow: wfName,
        headSha: run.head_sha,
        kind: "transient",
        ok,
        action: "rerun",
        summary: ok ? "Đã tự động bấm chạy lại lượt gặp lỗi mạng tạm thời." : "Chưa chạy lại được (cần kiểm tra quyền Actions).",
      });
      continue;
    }

    if (diag.kind === "known_pattern") {
      let appliedFiles: string[] = [];
      let ok = false;
      if (diag.deterministicPatches?.length) {
        const res = applyVerifiedPatches(diag.deterministicPatches);
        ok = res.ok;
        appliedFiles = res.appliedFiles;
      } else if (diag.targetFiles.includes("locations/_objects.json")) {
        const bulb = healObjectsGlbBulbs(undefined, true);
        ok = true;
        appliedFiles = bulb.changed ? ["locations/_objects.json"] : [];
      }
      if (ok && diag.shouldRerun && !noRerun) await rerunFailedRun(repo, run.id, token).catch(() => {});
      appendCiHealLog({
        timestamp: new Date().toISOString(),
        runId: run.id,
        workflow: wfName,
        headSha: run.head_sha,
        kind: "known_pattern",
        ok,
        action: "patched",
        summary: diag.summary,
        files: appliedFiles,
      });
      continue;
    }

    // code_error -> 3-attempt surgical AI self-repair loop (atomic rollback if ANY gate fails!)
    const repair = await runSelfCoderLoop({
      goal: `Sửa lỗi GitHub Actions trong workflow ${wfName} (run #${run.id}):\n${diag.summary}`,
      files: diag.targetFiles,
      initialError: diag.snippet,
      maxAttempts: 3,
    });
    if (repair.ok && diag.shouldRerun && !noRerun) {
      await rerunFailedRun(repo, run.id, token).catch(() => {});
    }
    appendCiHealLog({
      timestamp: new Date().toISOString(),
      runId: run.id,
      workflow: wfName,
      headSha: run.head_sha,
      kind: "code_error",
      ok: repair.ok,
      action: repair.ok ? "patched" : "alert",
      summary: repair.ok
        ? `AI (${repair.provider}) đã tự vá lỗi và vượt qua toàn bộ kiểm thử (${repair.appliedFiles.join(", ")}).`
        : `AI chưa tự vá được sau ${repair.attempts} lần (đã khôi phục nguyên trạng an toàn).`,
      files: repair.appliedFiles,
    });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  main().catch((err) => {
    console.error("❌ CI-HEALER ERROR:", err);
    process.exit(1);
  });
}
