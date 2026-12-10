import type { ServiceNamespace } from "./services/tenancy-client.js";

/** Granting or removing it needs a recent sign-in. */
export const OWNER_ROLE = "owner";

/** The partition roles every partition has, in display order. */
export const STANDARD_ROLES = [OWNER_ROLE, "admin", "member"] as const;

/** Bound to service accounts only; never offered to people. */
const HIDDEN_ROLES = new Set(["service"]);

/**
 * Roles an admin can give a person: owner, admin and member, then every other
 * role any registered service binds permissions to (e.g. `moderator`), A–Z.
 */
export function roleCatalog(namespaces: ServiceNamespace[]): string[] {
  const extra = new Set<string>();
  for (const ns of namespaces) {
    for (const role of Object.keys(ns.roleBindings)) {
      if (HIDDEN_ROLES.has(role)) continue;
      if ((STANDARD_ROLES as readonly string[]).includes(role)) continue;
      extra.add(role);
    }
  }
  return [...STANDARD_ROLES, ...[...extra].sort()];
}

/** `crawl_operate` → "Crawl operate". */
export function humanise(id: string): string {
  const words = id.replace(/[_-]+/g, " ").trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** `service_opportunities` → "Opportunities". */
export function serviceLabel(namespace: string): string {
  return humanise(namespace.replace(/^service_/, ""));
}

export interface RoleGrant {
  service: string;
  permissions: string[];
}

/** What `role` can do, per service, in plain words. Services sorted by label. */
export function describeRole(
  role: string,
  namespaces: ServiceNamespace[],
): RoleGrant[] {
  const out: RoleGrant[] = [];
  for (const ns of namespaces) {
    const perms = ns.roleBindings[role]?.permissions ?? [];
    if (perms.length === 0) continue;
    out.push({
      service: serviceLabel(ns.namespace),
      permissions: [...perms].sort().map(humanise),
    });
  }
  return out.sort((a, b) => a.service.localeCompare(b.service));
}
