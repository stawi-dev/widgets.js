import type { AdminManifest, AdminWizard } from "../manifest.js";

/** Settings panel sections, in nav order. */
export const SECTIONS = [
  "general",
  "members",
  "authentication",
  "payments",
  "notifications",
  "other",
] as const;

export type AdminSection = (typeof SECTIONS)[number];

export function isSection(v: unknown): v is AdminSection {
  return typeof v === "string" && (SECTIONS as readonly string[]).includes(v);
}

/** Manifests published before `Wizard.section` existed, by service. */
const BY_SERVICE = new Map<string, AdminSection>([
  ["tenancy", "general"],
  ["payment", "payments"],
  ["payments", "payments"],
  ["checkout", "payments"],
  ["notification", "notifications"],
  ["notifications", "notifications"],
  ["authentication", "authentication"],
]);

/**
 * Where a wizard belongs: its own `section` when it names a known one
 * (any case), else the service's usual home, else Other settings.
 */
export function sectionOf(m: AdminManifest, w: AdminWizard): AdminSection {
  const own = w.section?.trim().toLowerCase();
  if (isSection(own)) return own;
  return BY_SERVICE.get(m.service.replace(/^service_/, "")) ?? "other";
}
