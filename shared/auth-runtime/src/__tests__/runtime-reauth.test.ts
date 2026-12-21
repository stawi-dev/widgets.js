import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createAuthRuntime } from "../runtime.js";
import {
  _setDiscoveryForTest,
  clearDiscoveryCache,
} from "../shared/discovery.js";
import { __redirectInternals } from "../oauth-redirect.js";

function b64url(obj: unknown): string {
  return Buffer.from(JSON.stringify(obj)).toString("base64url");
}

function jwt(payload: Record<string, unknown>): string {
  return `${b64url({ alg: "none", typ: "JWT" })}.${b64url(payload)}.sig`;
}

function waitForState(
  rt: ReturnType<typeof createAuthRuntime>,
  target: string,
): Promise<void> {
  return new Promise<void>((resolve) => {
    const off = rt.onAuthStateChange((s) => {
      if (s === target) {
        off();
        resolve();
      }
    });
  });
}

function stubLocation(parts: {
  pathname?: string;
  search?: string;
  assign?: (url: string) => void;
}): void {
  Object.defineProperty(window, "location", {
    configurable: true,
    value: {
      origin: "https://app.example",
      href: `https://app.example${parts.pathname ?? "/"}${parts.search ?? ""}`,
      pathname: parts.pathname ?? "/",
      search: parts.search ?? "",
      assign: parts.assign ?? (() => {}),
    } as unknown as Location,
  });
}

/** Token endpoint that answers each code exchange with the next access token. */
function mockTokenEndpoint(accessTokens: string[]) {
  const issued = [...accessTokens];
  const fetchMock = vi.fn(
    async (input: RequestInfo | URL, _init?: RequestInit) => {
      void _init;
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/token")) {
        const at = issued.shift();
        return new Response(
          JSON.stringify({
            access_token: at,
            refresh_token: `rt-${at?.length}-${issued.length}`,
            expires_in: 300,
            token_type: "Bearer",
            id_token: "id",
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    },
  );
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

const config = {
  clientId: "c",
  idpBaseUrl: "https://i",
  apiBaseUrl: "https://a",
  redirectUri: "https://app.example/auth/callback",
  skipFedCM: true,
};

/** Runs the redirect half: start sign-in, then land on the callback. */
async function signInThroughRedirect(
  rt: ReturnType<typeof createAuthRuntime>,
  start: () => Promise<unknown>,
): Promise<URL> {
  let target = "";
  stubLocation({
    pathname: "/admin/",
    search: "?tab=users",
    assign: (u) => {
      target = u;
    },
  });
  void start();
  await vi.waitFor(() => expect(target).not.toBe(""));
  const authUrl = new URL(target);
  stubLocation({
    pathname: "/auth/callback",
    search: `?code=abc&state=${authUrl.searchParams.get("state")}`,
  });
  await rt.completeRedirect();
  return authUrl;
}

const originalFetch = globalThis.fetch;
let originalLocation: Location;

beforeEach(async () => {
  clearDiscoveryCache();
  _setDiscoveryForTest("https://i", {
    issuer: "https://i",
    authorization_endpoint: "https://i/auth",
    token_endpoint: "https://i/token",
  });
  originalLocation = window.location;
  sessionStorage.clear();
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase("stawi-auth-v1");
    req.onsuccess = req.onerror = req.onblocked = () => resolve();
  });
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  sessionStorage.clear();
  Object.defineProperty(window, "location", {
    configurable: true,
    value: originalLocation,
  });
});

describe("reauthenticate", () => {
  it("sends the user to the authorize endpoint with prompt=login and max_age=300 by default", async () => {
    mockTokenEndpoint([]);
    const rt = createAuthRuntime(config);
    await waitForState(rt, "unauthenticated");
    const assign = vi.fn();
    stubLocation({ pathname: "/admin/", search: "?tab=users", assign });

    void rt.reauthenticate();
    await vi.waitFor(() => expect(assign).toHaveBeenCalledTimes(1));

    const u = new URL(assign.mock.calls[0][0] as string);
    expect(u.origin + u.pathname).toBe("https://i/auth");
    expect(u.searchParams.get("prompt")).toBe("login");
    expect(u.searchParams.get("max_age")).toBe("300");
    expect(u.searchParams.get("client_id")).toBe("c");
    expect(u.searchParams.get("response_type")).toBe("code");
    expect(u.searchParams.get("code_challenge_method")).toBe("S256");
    expect(u.searchParams.get("code_challenge")).toBeTruthy();
    const stash = JSON.parse(
      sessionStorage.getItem(__redirectInternals.STASH_KEY)!,
    );
    expect(stash.state).toBe(u.searchParams.get("state"));
    expect(stash.returnTo).toBe("/admin/?tab=users");
    rt.destroy();
  });

  it("passes a caller-chosen max_age", async () => {
    mockTokenEndpoint([]);
    const rt = createAuthRuntime(config);
    await waitForState(rt, "unauthenticated");
    const assign = vi.fn();
    stubLocation({ assign });

    void rt.reauthenticate({ maxAge: 60 });
    await vi.waitFor(() => expect(assign).toHaveBeenCalledTimes(1));

    const u = new URL(assign.mock.calls[0][0] as string);
    expect(u.searchParams.get("max_age")).toBe("60");
    expect(u.searchParams.get("prompt")).toBe("login");
    rt.destroy();
  });

  it.each([0, -5, 1.5, Number.NaN])(
    "rejects max_age %s without navigating",
    async (maxAge) => {
      mockTokenEndpoint([]);
      const rt = createAuthRuntime(config);
      await waitForState(rt, "unauthenticated");
      const assign = vi.fn();
      stubLocation({ assign });

      await expect(rt.reauthenticate({ maxAge })).rejects.toMatchObject({
        code: "INVALID_CONFIG",
      });
      expect(assign).not.toHaveBeenCalled();
      rt.destroy();
    },
  );

  it("an ordinary sign-in does not force a login prompt", async () => {
    mockTokenEndpoint([]);
    const rt = createAuthRuntime(config);
    await waitForState(rt, "unauthenticated");
    const assign = vi.fn();
    stubLocation({ assign });
    globalThis.__TEST_FEDCM.handleGet = () => {
      const e = new Error("no session");
      e.name = "NetworkError";
      throw e;
    };

    void rt.ensureAuthenticated();
    await vi.waitFor(() => expect(assign).toHaveBeenCalledTimes(1));

    const u = new URL(assign.mock.calls[0][0] as string);
    expect(u.searchParams.has("prompt")).toBe(false);
    expect(u.searchParams.has("max_age")).toBe(false);
    globalThis.__TEST_FEDCM.reset();
    rt.destroy();
  });

  it("replaces the stored tokens with the fresh ones once the callback completes", async () => {
    const now = Math.floor(Date.now() / 1000);
    const oldToken = jwt({ sub: "u1", auth_time: 1_000 });
    const freshToken = jwt({ sub: "u1", auth_time: now, iat: now });
    const fetchMock = mockTokenEndpoint([oldToken, freshToken]);
    const rt = createAuthRuntime(config);
    await waitForState(rt, "unauthenticated");

    await signInThroughRedirect(rt, () => rt.ensureAuthenticated());
    expect(rt.getAuthTime()).toBe(1_000);

    const authUrl = await signInThroughRedirect(rt, () => rt.reauthenticate());
    expect(authUrl.searchParams.get("prompt")).toBe("login");
    expect(rt.getAuthTime()).toBe(now);
    expect((await rt.getClaims()).auth_time).toBe(now);

    await rt.fetch("/x");
    const apiCall = fetchMock.mock.calls.find(([u]) =>
      String(u).startsWith("https://a/x"),
    )!;
    const headers = apiCall[1]!.headers as Record<string, string>;
    expect(headers.Authorization ?? headers.authorization).toBe(
      `Bearer ${freshToken}`,
    );
    rt.destroy();
  });
});

describe("forceLogin", () => {
  it("sends prompt=login without max_age or a step-up check", async () => {
    mockTokenEndpoint([]);
    const rt = createAuthRuntime(config);
    await waitForState(rt, "unauthenticated");
    const assign = vi.fn();
    stubLocation({ pathname: "/login/", search: "?next=/jobs/", assign });

    void rt.forceLogin();
    await vi.waitFor(() => expect(assign).toHaveBeenCalledTimes(1));

    const u = new URL(assign.mock.calls[0][0] as string);
    expect(u.origin + u.pathname).toBe("https://i/auth");
    expect(u.searchParams.get("prompt")).toBe("login");
    expect(u.searchParams.has("max_age")).toBe(false);
    const stash = JSON.parse(
      sessionStorage.getItem(__redirectInternals.STASH_KEY)!,
    );
    expect(stash.returnTo).toBe("/login/?next=/jobs/");
    expect(stash.stepUp).toBeUndefined();
    rt.destroy();
  });

  it("skips FedCM even when it is enabled", async () => {
    mockTokenEndpoint([]);
    const rt = createAuthRuntime({ ...config, skipFedCM: false });
    await waitForState(rt, "unauthenticated");
    const assign = vi.fn();
    stubLocation({ assign });

    void rt.forceLogin();
    await vi.waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
    expect(
      new URL(assign.mock.calls[0][0] as string).searchParams.get("prompt"),
    ).toBe("login");
    rt.destroy();
  });

  it("accepts a different user on the callback and replaces the session", async () => {
    const now = Math.floor(Date.now() / 1000);
    const u1 = jwt({ sub: "u1", auth_time: now, iat: now });
    const u2 = jwt({ sub: "u2", auth_time: now, iat: now });
    mockTokenEndpoint([u1, u2]);
    const rt = createAuthRuntime(config);
    await waitForState(rt, "unauthenticated");

    await signInThroughRedirect(rt, () => rt.ensureAuthenticated());
    expect((await rt.getClaims()).sub).toBe("u1");

    const authUrl = await signInThroughRedirect(rt, () => rt.forceLogin());
    expect(authUrl.searchParams.get("prompt")).toBe("login");
    expect((await rt.getClaims()).sub).toBe("u2");
    rt.destroy();
  });

  it("accepts an older login on the callback because it is not step-up", async () => {
    const old = jwt({ sub: "u2", auth_time: 1_000, iat: 1_000 });
    mockTokenEndpoint([old]);
    const rt = createAuthRuntime(config);
    await waitForState(rt, "unauthenticated");

    await signInThroughRedirect(rt, () => rt.forceLogin());
    expect((await rt.getClaims()).sub).toBe("u2");
    expect(rt.getAuthTime()).toBe(1_000);
    rt.destroy();
  });
});

describe("step-up callback checks", () => {
  async function stepUpWith(fresh: Record<string, unknown>) {
    const oldToken = jwt({ sub: "u1", auth_time: 1_000, iat: 1_000 });
    const fetchMock = mockTokenEndpoint([oldToken, jwt(fresh)]);
    const rt = createAuthRuntime(config);
    await waitForState(rt, "unauthenticated");
    await signInThroughRedirect(rt, () => rt.ensureAuthenticated());
    const outcome = await signInThroughRedirect(rt, () =>
      rt.reauthenticate(),
    ).then(
      () => null,
      (e: unknown) => e,
    );
    return { rt, outcome, fetchMock, oldToken };
  }

  async function expectOldTokensKept(
    rt: ReturnType<typeof createAuthRuntime>,
    fetchMock: ReturnType<typeof mockTokenEndpoint>,
    oldToken: string,
  ) {
    expect(rt.getAuthTime()).toBe(1_000);
    await rt.fetch("/x");
    const apiCall = fetchMock.mock.calls.find(([u]) =>
      String(u).startsWith("https://a/x"),
    )!;
    const headers = apiCall[1]!.headers as Record<string, string>;
    expect(headers.Authorization).toBe(`Bearer ${oldToken}`);
  }

  it("refuses tokens for a different user and keeps the old ones", async () => {
    const now = Math.floor(Date.now() / 1000);
    const { rt, outcome, fetchMock, oldToken } = await stepUpWith({
      sub: "u2",
      auth_time: now,
      iat: now,
    });
    expect(outcome).toMatchObject({ code: "REAUTH_REJECTED" });
    await expectOldTokensKept(rt, fetchMock, oldToken);
    rt.destroy();
  });

  it("refuses a login older than the reauth request and keeps the old ones", async () => {
    const now = Math.floor(Date.now() / 1000);
    const { rt, outcome, fetchMock, oldToken } = await stepUpWith({
      sub: "u1",
      auth_time: now - 600,
      iat: now,
    });
    expect(outcome).toMatchObject({ code: "REAUTH_REJECTED" });
    await expectOldTokensKept(rt, fetchMock, oldToken);
    rt.destroy();
  });

  it("judges the login by the server clock, not the device clock", async () => {
    // Server clock 10 minutes behind the device: the login is fresh (iat and
    // auth_time agree) even though both are far in the device's past.
    const serverNow = Math.floor(Date.now() / 1000) - 600;
    const { rt, outcome } = await stepUpWith({
      sub: "u1",
      auth_time: serverNow,
      iat: serverNow + 2,
    });
    expect(outcome).toBeNull();
    expect(rt.getAuthTime()).toBe(serverNow);
    rt.destroy();
  });

  it("refuses a token without auth_time", async () => {
    const { rt, outcome } = await stepUpWith({ sub: "u1" });
    expect(outcome).toMatchObject({ code: "REAUTH_REJECTED" });
    expect(rt.getAuthTime()).toBe(1_000);
    rt.destroy();
  });
});

describe("getLoginAge", () => {
  afterEach(() => vi.useRealTimers());

  it("is the login's age at issue plus the time since the token arrived", async () => {
    // Server clock is an hour behind the device; the age ignores the gap.
    const serverNow = Math.floor(Date.now() / 1000) - 3_600;
    mockTokenEndpoint([
      jwt({ sub: "u1", auth_time: serverNow - 40, iat: serverNow }),
    ]);
    const rt = createAuthRuntime(config);
    await waitForState(rt, "unauthenticated");
    expect(rt.getLoginAge()).toBeUndefined();
    await signInThroughRedirect(rt, () => rt.ensureAuthenticated());
    expect(rt.getLoginAge()).toBeGreaterThanOrEqual(40);
    expect(rt.getLoginAge()).toBeLessThan(42);

    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 100_000 });
    expect(rt.getLoginAge()).toBeGreaterThanOrEqual(140);
    expect(rt.getLoginAge()).toBeLessThan(142);
    rt.destroy();
  });

  it("uses the device clock when the token has no iat", async () => {
    const now = Math.floor(Date.now() / 1000);
    mockTokenEndpoint([jwt({ sub: "u1", auth_time: now - 50 })]);
    const rt = createAuthRuntime(config);
    await waitForState(rt, "unauthenticated");
    await signInThroughRedirect(rt, () => rt.ensureAuthenticated());
    expect(rt.getLoginAge()).toBeGreaterThanOrEqual(50);
    expect(rt.getLoginAge()).toBeLessThan(52);
    rt.destroy();
  });

  it("is undefined without auth_time", async () => {
    mockTokenEndpoint([jwt({ sub: "u1", iat: 5 })]);
    const rt = createAuthRuntime(config);
    await waitForState(rt, "unauthenticated");
    await signInThroughRedirect(rt, () => rt.ensureAuthenticated());
    expect(rt.getLoginAge()).toBeUndefined();
    rt.destroy();
  });
});

describe("getAuthTime", () => {
  it("is undefined before sign-in", async () => {
    mockTokenEndpoint([]);
    const rt = createAuthRuntime(config);
    expect(rt.getAuthTime()).toBeUndefined();
    await waitForState(rt, "unauthenticated");
    expect(rt.getAuthTime()).toBeUndefined();
    rt.destroy();
  });

  it.each([
    ["missing", {}],
    ["a string", { auth_time: "1000" }],
    ["not finite", { auth_time: null }],
  ])("is undefined when auth_time is %s", async (_name, extra) => {
    mockTokenEndpoint([jwt({ sub: "u1", ...extra })]);
    const rt = createAuthRuntime(config);
    await waitForState(rt, "unauthenticated");
    await signInThroughRedirect(rt, () => rt.ensureAuthenticated());
    expect(rt.getAuthTime()).toBeUndefined();
    rt.destroy();
  });

  it("is undefined for an opaque access token", async () => {
    mockTokenEndpoint(["opaque-token"]);
    const rt = createAuthRuntime(config);
    await waitForState(rt, "unauthenticated");
    await signInThroughRedirect(rt, () => rt.ensureAuthenticated());
    expect(rt.getAuthTime()).toBeUndefined();
    rt.destroy();
  });
});
