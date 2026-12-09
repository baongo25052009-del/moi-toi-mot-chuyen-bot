import fs from "node:fs";
import { z } from "zod";
import { ActionRowSchema, type CheckResult } from "./action-check";

export function loadActionManifest(file: string): unknown {
  if (!fs.existsSync(file)) throw new Error(`Missing action manifest: ${file}. Every narrated clause needs an action; omission never passes.`);
  const data: unknown = JSON.parse(fs.readFileSync(file, "utf8"));
  return z.object({ actions: z.array(ActionRowSchema).min(1) }).passthrough().parse(data).actions;
}
/** --force never makes a failed action eligible for final delivery. Draft is
 * explicit and gets a candidate name; finalization rechecks without bypasses. */
export const mayRenderCandidate = (result: CheckResult, opts: { draft?: boolean; preview?: boolean; force?: boolean; diagnostic?: boolean }): boolean => result.structuralOk || !!(opts.draft || opts.preview || opts.diagnostic);
export const actionExitCode = (result: CheckResult): number => result.ok ? 0 : 2;
