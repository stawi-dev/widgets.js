import type { Translator } from "../i18n/index.js";
import { toAdminError } from "./errors.js";
import { isFreshLoginRequired } from "./fresh-login.js";

const NETWORK = new Set([
  "NETWORK_ERROR",
  "NETWORK_TIMEOUT",
  "OFFLINE",
  "unavailable",
  "deadline_exceeded",
]);
const LAST_OWNER = /at least one (active )?owner/i;
const SIGN_IN = new Set([
  "unauthenticated",
  "TOKEN_EXPIRED",
  "NOT_AUTHENTICATED",
  "API_UNAUTHORIZED",
]);

/** Turns any failure into a sentence a partition admin can act on. */
export function friendlyError(err: unknown, t: Translator): string {
  const e = toAdminError(err);
  switch (e.code) {
    case "failed_precondition":
      // Tenancy's last-owner guard says "at least one owner".
      return LAST_OWNER.test(e.message)
        ? t("errors.lastOwner")
        : t("errors.precondition");
    case "permission_denied":
    case "API_FORBIDDEN":
      // Tenancy refuses owner grants by non-owners with a message naming the role.
      return /\bowner\b/i.test(e.message)
        ? t("roles.ownerLocked")
        : t("errors.permission");
    case "invalid_argument":
    case "API_VALIDATION":
      return t("errors.invalid");
    case "already_exists":
      return t("errors.exists");
    case "not_found":
    case "API_NOT_FOUND":
      return t("errors.notFound");
  }
  if (isFreshLoginRequired(e)) return t("errors.freshLogin");
  if (SIGN_IN.has(e.code)) return t("errors.signIn");
  if (NETWORK.has(e.code)) return t("errors.network");
  return t("errors.generic");
}
