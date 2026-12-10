import type { AuthRuntime } from "@stawi/auth-runtime";
import { adminError, fromConnectError, toAdminError } from "./errors.js";

const HEADER_BYTES = 5;
const COMPRESSED_FLAG = 0x01;
const TRAILER_FLAG = 0x02;

/** Wraps a JSON request in the single envelope a server-streaming RPC expects. */
export function encodeEnvelope(json: string): ArrayBuffer {
  const payload = new TextEncoder().encode(json);
  const out = new Uint8Array(HEADER_BYTES + payload.length);
  new DataView(out.buffer).setUint32(1, payload.length);
  out.set(payload, HEADER_BYTES);
  return out.buffer;
}

function parse<T>(json: string): T {
  try {
    return JSON.parse(json) as T;
  } catch {
    throw adminError("invalid_response", "Invalid JSON in Connect stream");
  }
}

/**
 * Decodes a Connect server-stream body: envelopes of 1 flag byte, a 4-byte
 * big-endian length and JSON. A trailer carrying `error` is thrown.
 */
export function decodeStream<T>(buf: ArrayBuffer): T[] {
  const bytes = new Uint8Array(buf);
  const view = new DataView(buf);
  const out: T[] = [];
  let offset = 0;
  while (offset < bytes.length) {
    if (offset + HEADER_BYTES > bytes.length) {
      throw adminError("invalid_response", "Truncated Connect stream");
    }
    const flags = view.getUint8(offset);
    const end = offset + HEADER_BYTES + view.getUint32(offset + 1);
    if (end > bytes.length) {
      throw adminError("invalid_response", "Truncated Connect stream");
    }
    if (flags & COMPRESSED_FLAG) {
      throw adminError("unsupported", "Compressed Connect envelopes");
    }
    const json = new TextDecoder().decode(
      bytes.subarray(offset + HEADER_BYTES, end),
    );
    offset = end;
    if (flags & TRAILER_FLAG) {
      const trailer = parse<{ error?: unknown }>(json);
      if (trailer.error) {
        throw (
          fromConnectError(trailer.error) ??
          adminError("unknown", "Stream failed")
        );
      }
      continue;
    }
    out.push(parse<T>(json));
  }
  return out;
}

export interface ConnectTransport {
  unary<T>(rpc: string, body: unknown): Promise<T>;
  /** Collects every `data` item of every streamed message. */
  stream<T>(rpc: string, body: unknown): Promise<T[]>;
}

/** One unary Connect JSON call to a full URL. */
export async function connectUnary<T>(
  runtime: Pick<AuthRuntime, "fetch">,
  url: string,
  body: unknown,
): Promise<T> {
  const res = await runtime
    .fetch<T>(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Connect-Protocol-Version": "1",
      },
      body: JSON.stringify(body),
    })
    .catch((err: unknown) => {
      throw toAdminError(err);
    });
  // Some deployments answer 200 with a bare Connect error body.
  const embedded = fromConnectError(res);
  if (embedded) throw embedded;
  return (res ?? {}) as T;
}

/** Connect JSON over the auth runtime (tokens, DPoP) for one service. */
export function connectTransport(
  runtime: Pick<AuthRuntime, "fetch">,
  baseUrl: string,
  service: string,
): ConnectTransport {
  const base = baseUrl.replace(/\/+$/, "");
  const url = (rpc: string) => `${base}/${service}/${rpc}`;

  return {
    unary<T>(rpc: string, body: unknown): Promise<T> {
      return connectUnary<T>(runtime, url(rpc), body);
    },

    async stream<T>(rpc: string, body: unknown): Promise<T[]> {
      const buf = await runtime
        .fetch<ArrayBuffer>(url(rpc), {
          method: "POST",
          headers: {
            "Content-Type": "application/connect+json",
            Accept: "application/connect+json",
            "Connect-Protocol-Version": "1",
          },
          body: encodeEnvelope(JSON.stringify(body)),
          responseType: "arraybuffer",
        })
        .catch((err: unknown) => {
          throw toAdminError(err);
        });
      const out: T[] = [];
      for (const msg of decodeStream<{ data?: T[] | T }>(buf)) {
        const data = msg?.data;
        if (data === undefined || data === null) continue;
        if (Array.isArray(data)) out.push(...data);
        else out.push(data);
      }
      return out;
    },
  };
}
