import {
  SUPPORTED_SCHEMA_VERSION,
  type AdminManifest,
  type AdminWizard,
} from "../manifest.js";

export interface ParsedManifests {
  manifests: AdminManifest[];
  /** Services whose manifest needs a newer admin build. */
  outdated: string[];
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Validates `ListAdminManifests` output. The server already filtered by
 * permission; PLATFORM wizards are also hidden here unless the caller is an
 * operator, so the UI never offers what it cannot use.
 */
export function parseManifests(
  raw: unknown[],
  opts: { isOperator: boolean },
): ParsedManifests {
  const manifests: AdminManifest[] = [];
  const outdated: string[] = [];
  for (const item of raw) {
    if (!isObj(item) || typeof item.service !== "string") continue;
    const version = item.schemaVersion;
    if (
      typeof version !== "number" ||
      !Number.isInteger(version) ||
      version < 1
    )
      continue;
    if (version > SUPPORTED_SCHEMA_VERSION) {
      outdated.push(item.service);
      continue;
    }
    const wizards = (Array.isArray(item.wizards) ? item.wizards : [])
      .filter((w): w is AdminWizard => isObj(w) && typeof w.id === "string")
      .filter((w) => opts.isOperator || w.scope !== "PLATFORM");
    if (wizards.length === 0) continue;
    manifests.push({
      schemaVersion: version,
      service: item.service,
      audiencePath:
        typeof item.audiencePath === "string" ? item.audiencePath : "",
      wizards,
    });
  }
  return { manifests, outdated };
}
