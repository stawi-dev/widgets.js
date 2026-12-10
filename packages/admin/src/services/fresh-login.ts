import type { AuthRuntime } from "@stawi/auth-runtime";
import { toAdminError } from "./errors.js";

/** Seconds: how recent a login sensitive actions need (the services' window). */
export const FRESH_LOGIN_MAX_AGE = 300;

const FRESH_LOGIN_MESSAGE = "fresh login required";

/** Code of the error raised when the user declines to sign in again. */
export const CANCELLED = "cancelled";

type AuthTimeSource = Pick<AuthRuntime, "getAuthTime" | "getClaims">;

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
 * by the access token's `auth_time`. After a page load the runtime may not
 * hold an access token yet, so the claims are read (which fetches one).
 */
export async function hasFreshLogin(
  runtime: AuthTimeSource,
  nowMs: number = Date.now(),
): Promise<boolean> {
  let authTime = runtime.getAuthTime();
  if (authTime === undefined) {
    try {
      const claim = (await runtime.getClaims()).auth_time;
      if (typeof claim === "number" && Number.isFinite(claim)) authTime = claim;
    } catch {
      return false;
    }
  }
  if (authTime === undefined) return false;
  return nowMs / 1000 - authTime <= FRESH_LOGIN_MAX_AGE;
}

export interface FreshLoginDeps {
  runtime: AuthTimeSource & Pick<AuthRuntime, "reauthenticate">;
  /**
   * Asks the user to sign in again. Resolves when they agree; rejects with
   * an `AdminError` coded `cancelled` when they decline.
   */
  ask: () => Promise<void>;
  now?: () => number;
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
  if (
    opts.sensitive &&
    !(await hasFreshLogin(deps.runtime, (deps.now ?? Date.now)()))
  ) {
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
