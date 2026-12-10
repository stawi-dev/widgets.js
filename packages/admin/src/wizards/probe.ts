import type { ProbeResult } from "../manifest.js";

const STATES = new Set(["COMPLETE", "INCOMPLETE", "ERROR"]);

/** A check RPC's answer: `{result: ProbeResult}` or a bare ProbeResult. */
export function parseProbe(res: unknown): ProbeResult {
  const o = (res ?? {}) as Record<string, unknown>;
  const r = (
    typeof o.result === "object" && o.result !== null ? o.result : o
  ) as Record<string, unknown>;
  const message =
    typeof r.message === "string" && r.message ? r.message : undefined;
  if (typeof r.state === "string" && STATES.has(r.state)) {
    return {
      state: r.state as ProbeResult["state"],
      ...(message ? { message } : {}),
    };
  }
  return { state: "ERROR", ...(message ? { message } : {}) };
}
