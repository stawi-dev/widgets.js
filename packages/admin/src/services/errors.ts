/**
 * Error raised by the admin data layer. `code` is the Connect error code
 * (e.g. "failed_precondition") when the server supplied one, the auth
 * runtime's `AuthError` code when it did not, or a client-side code
 * ("invalid_response", "unsupported").
 */
export class AdminError extends Error {
  /** Connect error details (e.g. protovalidate violations), when sent. */
  details?: unknown[];

  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "AdminError";
  }
}

export function adminError(code: string, detail?: string): AdminError {
  return new AdminError(code, detail ? `${code}: ${detail}` : code);
}

/** Turns a Connect error object into an `AdminError`, or undefined without a code. */
export function fromConnectError(value: unknown): AdminError | undefined {
  if (!value || typeof value !== "object") return undefined;
  const { code, message, details } = value as {
    code?: unknown;
    message?: unknown;
    details?: unknown;
  };
  if (typeof code !== "string" || code.length === 0) return undefined;
  const err = adminError(
    code,
    typeof message === "string" && message.length > 0 ? message : undefined,
  );
  if (Array.isArray(details)) err.details = details;
  return err;
}

/**
 * Normalises anything `runtime.fetch` throws. The runtime raises on a non-2xx
 * response with the body embedded in the message (`API 400: {"code":…}`), so
 * the server's own Connect code is recovered from there when present.
 */
export function toAdminError(err: unknown): AdminError {
  if (err instanceof AdminError) return err;
  const raw = err as { code?: unknown; message?: unknown } | null;
  const message =
    raw && typeof raw.message === "string" ? raw.message : String(err);
  const start = message.indexOf("{");
  if (start !== -1) {
    const body = message.slice(start);
    try {
      const embedded = fromConnectError(JSON.parse(body));
      if (embedded) return embedded;
    } catch {
      // The runtime cuts bodies at 200 characters, which breaks the JSON;
      // the Connect code leads the body, so it usually survives the cut.
      const code = /"code"\s*:\s*"([a-z_]+)"/.exec(body)?.[1];
      if (code) return adminError(code, message);
    }
  }
  // A 409 is a conflict whatever the body says (a proxy may replace it).
  if (/^API 409\b/.test(message)) return adminError("aborted", message);
  const code = raw && typeof raw.code === "string" ? raw.code : "unknown";
  return adminError(code, message);
}
