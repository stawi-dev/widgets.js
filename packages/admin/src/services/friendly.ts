import type { Translator } from "../i18n/index.js";
import { toAdminError } from "./errors.js";

const NETWORK = new Set([
  "NETWORK_ERROR",
  "NETWORK_TIMEOUT",
  "OFFLINE",
  "unavailable",
  "deadline_exceeded",
]);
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
      return /owner/i.test(e.message)
        ? t("errors.lastOwner")
        : t("errors.precondition");
    case "permission_denied":
    case "API_FORBIDDEN":
      return t("errors.permission");
    case "invalid_argument":
      return t("errors.invalid");
    case "already_exists":
      return t("errors.exists");
    case "not_found":
      return t("errors.notFound");
  }
  if (SIGN_IN.has(e.code)) return t("errors.signIn");
  if (NETWORK.has(e.code)) return t("errors.network");
  return t("errors.generic");
}
