import { vi } from "vitest";
import type { AuthRuntime, AuthState } from "@stawi/auth-runtime";

/** A handler answers one RPC with its response message (or messages, for a stream). */
export type RpcHandler = (body: any) => unknown | Promise<unknown>;

/** Thrown from a handler to answer with a Connect error. */
export class RpcFailure extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status = 400,
  ) {
    super(message);
  }
}

function frame(flags: number, json: string): Uint8Array {
  const payload = new TextEncoder().encode(json);
  const out = new Uint8Array(5 + payload.length);
  out[0] = flags;
  new DataView(out.buffer).setUint32(1, payload.length);
  out.set(payload, 5);
  return out;
}

/** Builds a Connect server-stream body: messages, then the end-of-stream trailer. */
export function streamBody(
  messages: unknown[],
  error?: { code: string; message: string },
): ArrayBuffer {
  const parts = [
    ...messages.map((m) => frame(0, JSON.stringify(m))),
    frame(0x02, JSON.stringify(error ? { error } : {})),
  ];
  const len = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(len);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out.buffer;
}

function decodeRequestEnvelope(buf: ArrayBuffer): unknown {
  const bytes = new Uint8Array(buf);
  const len = new DataView(buf).getUint32(1);
  return JSON.parse(new TextDecoder().decode(bytes.subarray(5, 5 + len)));
}

export interface FakeRuntimeOptions {
  roles?: string[];
  claims?: Record<string, unknown>;
  state?: AuthState;
  routes?: Record<string, RpcHandler>;
  /** `auth_time` (unix seconds) of the current login; undefined = unknown. */
  authTime?: number;
}

export interface FakeRuntime extends AuthRuntime {
  /** Every call made, as `{ url, rpc, body }`. */
  calls: { url: string; rpc: string; body: any }[];
  routes: Record<string, RpcHandler>;
}

/**
 * An AuthRuntime whose `fetch` is the Connect boundary: requests are routed
 * by RPC name to handlers, stream requests get an enveloped body back, and
 * an `RpcFailure` is surfaced the way the real runtime does (an error whose
 * message embeds the Connect error JSON).
 */
export function fakeRuntime(opts: FakeRuntimeOptions = {}): FakeRuntime {
  const routes: Record<string, RpcHandler> = { ...(opts.routes ?? {}) };
  const calls: FakeRuntime["calls"] = [];
  const state = opts.state ?? "authenticated";
  let authTime = opts.authTime;

  const fetchImpl = async (url: string, init: any = {}) => {
    const rpc = url.split("/").pop() ?? "";
    const isStream = init.responseType === "arraybuffer";
    const body =
      init.body instanceof ArrayBuffer
        ? decodeRequestEnvelope(init.body)
        : init.body
          ? JSON.parse(init.body)
          : undefined;
    calls.push({ url, rpc, body });
    const handler = routes[rpc];
    if (!handler) {
      const err = new Error(
        `API 404: {"code":"unimplemented","message":"no route ${rpc}"}`,
      );
      (err as any).code = "API_ERROR";
      throw err;
    }
    try {
      const out = await handler(body);
      if (isStream) return streamBody(Array.isArray(out) ? out : [out]);
      return out;
    } catch (e) {
      if (e instanceof RpcFailure) {
        const err = new Error(
          `API ${e.status}: ${JSON.stringify({ code: e.code, message: e.message })}`,
        );
        (err as any).code = "API_ERROR";
        throw err;
      }
      throw e;
    }
  };

  return {
    version: "test",
    calls,
    routes,
    getState: () => state,
    onAuthStateChange: (cb: (s: AuthState) => void) => {
      cb(state);
      return () => {};
    },
    onSecurityEvent: () => () => {},
    onFedcmEvent: () => () => {},
    ensureAuthenticated: vi.fn().mockResolvedValue(undefined),
    completeRedirect: vi.fn(),
    logout: vi.fn().mockResolvedValue(undefined),
    fetch: vi.fn(fetchImpl) as any,
    upload: vi.fn(),
    getRoles: vi.fn().mockResolvedValue(opts.roles ?? []),
    getClaims: vi.fn().mockResolvedValue(opts.claims ?? {}),
    getAuthTime: vi.fn(() => authTime),
    getLoginAge: vi.fn(() =>
      authTime === undefined ? undefined : Date.now() / 1000 - authTime,
    ),
    // Stands in for a sign-in that completes without leaving the page.
    reauthenticate: vi.fn(async () => {
      authTime = Math.floor(Date.now() / 1000);
    }),
    forceLogin: vi.fn().mockResolvedValue(undefined),
    prefetchDiscovery: vi.fn().mockResolvedValue(undefined),
    destroy: vi.fn(),
  } as unknown as FakeRuntime;
}
