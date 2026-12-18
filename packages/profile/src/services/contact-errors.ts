/** Thrown when CheckVerification answers success: false (a wrong or expired code). */
export class WrongCodeError extends Error {
  constructor() {
    super("verification code did not match");
    this.name = "WrongCodeError";
  }
}

function statusOf(err: unknown): number | undefined {
  const code = (err as { code?: unknown } | null)?.code;
  if (code === "API_FORBIDDEN") return 403;
  if (code === "API_UNAUTHORIZED") return 401;
  if (code === "API_NOT_FOUND") return 404;
  if (code === "API_VALIDATION") return 400;
  if (code === "API_SERVER_ERROR") return 500;
  const m = /^API (\d{3})\b/.exec(err instanceof Error ? err.message : "");
  return m ? Number(m[1]) : undefined;
}

/**
 * The i18n key of a plain message for a failed contact action. A 403 means
 * the service does not let people do this for their own profile yet
 * (service-profile #742), so it reads "not available yet", never a crash.
 */
export function contactErrorKey(err: unknown): string {
  if (err instanceof WrongCodeError) return "verify.wrongCode";
  const status = statusOf(err);
  if (status === 403) return "contacts.error.notAvailable";
  if (status === 401) return "contacts.error.signIn";
  if (status === 400) return "contacts.error.invalid";
  if (status === 404) return "contacts.error.notFound";
  const code = (err as { code?: unknown } | null)?.code;
  if (
    code === "NETWORK_ERROR" ||
    code === "OFFLINE" ||
    code === "NETWORK_TIMEOUT"
  )
    return "errors.network";
  return "contacts.error.failed";
}
