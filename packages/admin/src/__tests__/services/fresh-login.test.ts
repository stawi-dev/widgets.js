import { describe, it, expect, vi } from "vitest";
import {
  FRESH_LOGIN_MAX_AGE,
  hasFreshLogin,
  isFreshLoginCancelled,
  isFreshLoginRequired,
  runWithFreshLogin,
} from "../../services/fresh-login.js";
import { adminError, AdminError } from "../../services/errors.js";

const NOW_MS = 1_800_000_000_000;
const NOW = NOW_MS / 1000;

/** What the auth runtime throws for a Connect error answered with HTTP 401. */
function freshLoginRejection(): Error {
  const err = new Error(
    'API 401: {"code":"unauthenticated","message":"fresh login required (max_age=300)"}',
  );
  (err as Error & { code: string }).code = "API_UNAUTHORIZED";
  return err;
}

function runtimeWith(authTime?: number, claims: Record<string, unknown> = {}) {
  let current = authTime;
  return {
    getAuthTime: vi.fn(() => current),
    getClaims: vi.fn(async () => claims),
    reauthenticate: vi.fn(async () => {
      current = NOW;
    }),
  };
}

describe("isFreshLoginRequired", () => {
  it("recognises the server's fresh-login rejection from the runtime", () => {
    expect(isFreshLoginRequired(freshLoginRejection())).toBe(true);
  });

  it("recognises it as an AdminError and as a 200 Connect error body", () => {
    expect(
      isFreshLoginRequired(
        adminError("unauthenticated", "fresh login required (max_age=300)"),
      ),
    ).toBe(true);
  });

  it.each([
    [
      "another unauthenticated error",
      adminError("unauthenticated", "token expired"),
    ],
    ["a bare unauthenticated error", adminError("unauthenticated")],
    [
      "the phrase under another code",
      adminError("permission_denied", "fresh login required"),
    ],
    [
      "the phrase not at the start",
      adminError("unauthenticated", "no fresh login required here"),
    ],
    ["a network failure", new Error("Failed to fetch")],
    ["nothing", undefined],
  ])("ignores %s", (_name, err) => {
    expect(isFreshLoginRequired(err)).toBe(false);
  });
});

describe("hasFreshLogin", () => {
  it("is true within five minutes of the last login", async () => {
    expect(await hasFreshLogin(runtimeWith(NOW - 299), NOW_MS)).toBe(true);
    expect(
      await hasFreshLogin(runtimeWith(NOW - FRESH_LOGIN_MAX_AGE), NOW_MS),
    ).toBe(true);
  });

  it("is false after five minutes", async () => {
    expect(await hasFreshLogin(runtimeWith(NOW - 301), NOW_MS)).toBe(false);
  });

  it("is false without an auth_time anywhere", async () => {
    expect(await hasFreshLogin(runtimeWith(undefined), NOW_MS)).toBe(false);
  });

  it("falls back to the token claims when the runtime holds no token yet", async () => {
    const rt = runtimeWith(undefined, { auth_time: NOW - 10 });
    expect(await hasFreshLogin(rt, NOW_MS)).toBe(true);
    expect(rt.getClaims).toHaveBeenCalled();
  });

  it("ignores a non-numeric auth_time claim", async () => {
    const rt = runtimeWith(undefined, { auth_time: String(NOW) });
    expect(await hasFreshLogin(rt, NOW_MS)).toBe(false);
  });

  it("is false when the claims cannot be read", async () => {
    const rt = runtimeWith(undefined);
    rt.getClaims.mockRejectedValue(new Error("not signed in"));
    expect(await hasFreshLogin(rt, NOW_MS)).toBe(false);
  });
});

describe("runWithFreshLogin", () => {
  it("runs an ordinary call straight away", async () => {
    const runtime = runtimeWith(undefined);
    const ask = vi.fn();
    const call = vi.fn().mockResolvedValue("ok");
    await expect(runWithFreshLogin({ runtime, ask }, call)).resolves.toBe("ok");
    expect(ask).not.toHaveBeenCalled();
    expect(runtime.reauthenticate).not.toHaveBeenCalled();
  });

  it("runs a sensitive call straight away when the login is fresh", async () => {
    const runtime = runtimeWith(NOW - 30);
    const ask = vi.fn();
    const call = vi.fn().mockResolvedValue("ok");
    await expect(
      runWithFreshLogin({ runtime, ask, now: () => NOW_MS }, call, {
        sensitive: true,
      }),
    ).resolves.toBe("ok");
    expect(ask).not.toHaveBeenCalled();
  });

  it("signs in again before a sensitive call when the login is stale", async () => {
    const runtime = runtimeWith(NOW - 600);
    const order: string[] = [];
    const ask = vi.fn(async () => {
      order.push("ask");
    });
    runtime.reauthenticate.mockImplementation(async () => {
      order.push("reauth");
    });
    const call = vi.fn(async () => {
      order.push("call");
      return "ok";
    });
    await expect(
      runWithFreshLogin({ runtime, ask, now: () => NOW_MS }, call, {
        sensitive: true,
      }),
    ).resolves.toBe("ok");
    expect(order).toEqual(["ask", "reauth", "call"]);
    expect(runtime.reauthenticate).toHaveBeenCalledWith({ maxAge: 300 });
  });

  it("does not send a sensitive call when the user declines", async () => {
    const runtime = runtimeWith(undefined);
    const ask = vi.fn().mockRejectedValue(adminError("cancelled"));
    const call = vi.fn();
    const err = await runWithFreshLogin({ runtime, ask }, call, {
      sensitive: true,
    }).catch((e: unknown) => e);
    expect(isFreshLoginCancelled(err)).toBe(true);
    expect(call).not.toHaveBeenCalled();
    expect(runtime.reauthenticate).not.toHaveBeenCalled();
  });

  it("signs in again and retries once after a fresh-login rejection", async () => {
    const runtime = runtimeWith(NOW - 30);
    const ask = vi.fn().mockResolvedValue(undefined);
    const call = vi
      .fn()
      .mockRejectedValueOnce(freshLoginRejection())
      .mockResolvedValueOnce("ok");
    await expect(runWithFreshLogin({ runtime, ask }, call)).resolves.toBe("ok");
    expect(call).toHaveBeenCalledTimes(2);
    expect(runtime.reauthenticate).toHaveBeenCalledTimes(1);
    expect(runtime.reauthenticate).toHaveBeenCalledWith({ maxAge: 300 });
  });

  it("retries only once", async () => {
    const runtime = runtimeWith(NOW - 30);
    const ask = vi.fn().mockResolvedValue(undefined);
    const call = vi.fn().mockRejectedValue(freshLoginRejection());
    const err = await runWithFreshLogin({ runtime, ask }, call).catch(
      (e: unknown) => e,
    );
    expect(isFreshLoginRequired(err)).toBe(true);
    expect(call).toHaveBeenCalledTimes(2);
    expect(runtime.reauthenticate).toHaveBeenCalledTimes(1);
  });

  it("does not sign in twice for a stale sensitive call the server still rejects", async () => {
    const runtime = runtimeWith(undefined);
    const ask = vi.fn().mockResolvedValue(undefined);
    const call = vi.fn().mockRejectedValue(freshLoginRejection());
    const err = await runWithFreshLogin({ runtime, ask }, call, {
      sensitive: true,
    }).catch((e: unknown) => e);
    expect(isFreshLoginRequired(err)).toBe(true);
    expect(call).toHaveBeenCalledTimes(1);
    expect(runtime.reauthenticate).toHaveBeenCalledTimes(1);
  });

  it("passes other failures through untouched", async () => {
    const runtime = runtimeWith(NOW - 30);
    const ask = vi.fn();
    const boom = adminError("failed_precondition", "no");
    const call = vi.fn().mockRejectedValue(boom);
    await expect(runWithFreshLogin({ runtime, ask }, call)).rejects.toBe(boom);
    expect(ask).not.toHaveBeenCalled();
    expect(call).toHaveBeenCalledTimes(1);
  });

  it("surfaces a failed sign-in without retrying", async () => {
    const runtime = runtimeWith(NOW - 30);
    runtime.reauthenticate.mockRejectedValue(new Error("popup closed"));
    const ask = vi.fn().mockResolvedValue(undefined);
    const call = vi.fn().mockRejectedValue(freshLoginRejection());
    await expect(runWithFreshLogin({ runtime, ask }, call)).rejects.toThrow(
      "popup closed",
    );
    expect(call).toHaveBeenCalledTimes(1);
  });
});

describe("isFreshLoginCancelled", () => {
  it("is true only for the cancelled code", () => {
    expect(isFreshLoginCancelled(new AdminError("cancelled", "x"))).toBe(true);
    expect(isFreshLoginCancelled(adminError("aborted"))).toBe(false);
    expect(isFreshLoginCancelled(new Error("cancelled"))).toBe(false);
  });
});
