import type { AuthRuntime } from "@stawi/auth-runtime";
import { toAdminError } from "./errors.js";

/** Seconds: how recent a login sensitive actions need (the services' window). */
export const FRESH_LOGIN_MAX_AGE = 300;

const FRESH_LOGIN_MESSAGE = "fresh login required";

/** Code of the error raised when the user declines to sign in again. */
export const CANCELLED = "cancelled";

type AuthTimeSource = Pick<AuthRuntime, "getLoginAge" | "getClaims">;

/**
 * True for the services' answer to a sensitive call made with an old login:
 * Connect code `unauthenticated` with a message starting "fresh login required".
 */
export function isFreshLoginRequired(err: unknown): boolean {
  if (err === undefined || err === null) return false;
  const e = toAdminError(err);
  if (e.code !== "unauthenticated") return false;
  const prefix = `${e.code}: `;
  const message = e.message.startsWith(prefix)
    ? e.message.slice(prefix.length)
    : e.message;
  return message.startsWith(FRESH_LOGIN_MESSAGE);
}

export function isFreshLoginCancelled(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    (err as { name?: unknown }).name === "AdminError" &&
    (err as { code?: unknown }).code === CANCELLED
  );
}

/**
 * Whether the user signed in within the last `FRESH_LOGIN_MAX_AGE` seconds,
 * by the runtime's login age, which is measured on the server's clock so a
 * device clock that is off neither loops the prompt nor admits an old
 * login. After a page load the runtime holds no access token yet, so the
 * claims are read first (which fetches one).
 */
export async function hasFreshLogin(runtime: AuthTimeSource): Promise<boolean> {
  let age = runtime.getLoginAge();
  if (age === undefined) {
    try {
      await runtime.getClaims();
    } catch {
      return false;
    }
    age = runtime.getLoginAge();
  }
  return age !== undefined && age <= FRESH_LOGIN_MAX_AGE;
}

export interface FreshLoginDeps {
  runtime: AuthTimeSource & Pick<AuthRuntime, "reauthenticate">;
  /**
   * Asks the user to sign in again. Resolves when they agree; rejects with
   * an `AdminError` coded `cancelled` when they decline.
   */
  ask: () => Promise<void>;
}

async function signInAgain(deps: FreshLoginDeps): Promise<void> {
  await deps.ask();
  await deps.runtime.reauthenticate({ maxAge: FRESH_LOGIN_MAX_AGE });
}

/**
 * Runs `call` under the fresh-login rule. A `sensitive` call made with a
 * login older than five minutes (or of unknown age) signs in again first.
 * Any call the server rejects with "fresh login required" signs in again and
 * is retried once, unless this run already signed in again.
 *
 * With the redirect sign-in the page navigates away during
 * `reauthenticate`, so the call is not sent; the user comes back signed in
 * and repeats it.
 */
export async function runWithFreshLogin<T>(
  deps: FreshLoginDeps,
  call: () => Promise<T>,
  opts: { sensitive?: boolean } = {},
): Promise<T> {
  let signedIn = false;
  if (opts.sensitive && !(await hasFreshLogin(deps.runtime))) {
    await signInAgain(deps);
    signedIn = true;
  }
  try {
    return await call();
  } catch (err) {
    if (signedIn || !isFreshLoginRequired(err)) throw err;
  }
  await signInAgain(deps);
  return call();
}
