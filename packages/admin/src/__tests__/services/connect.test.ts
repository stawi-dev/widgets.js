import { describe, it, expect } from "vitest";
import { decodeStream, encodeEnvelope } from "../../services/connect.js";
import { toAdminError } from "../../services/errors.js";
import { streamBody } from "../helpers/fake-runtime.js";

describe("Connect stream codec", () => {
  it("round-trips a request envelope", () => {
    const buf = encodeEnvelope('{"a":1}');
    const bytes = new Uint8Array(buf);
    expect(bytes[0]).toBe(0);
    expect(new DataView(buf).getUint32(1)).toBe(7);
  });

  it("decodes messages and skips an empty trailer", () => {
    expect(decodeStream(streamBody([{ data: [1] }, { data: [2] }]))).toEqual([
      { data: [1] },
      { data: [2] },
    ]);
  });

  it("throws the trailer's error with its code", () => {
    const body = streamBody([], { code: "permission_denied", message: "no" });
    expect(() => decodeStream(body)).toThrow(/permission_denied/);
  });

  it("rejects a truncated body", () => {
    const body = streamBody([{ data: [1] }]).slice(0, 7);
    expect(() => decodeStream(body)).toThrow(/Truncated/);
  });

  it("rejects compressed envelopes", () => {
    const bytes = new Uint8Array(streamBody([{ a: 1 }]));
    bytes[0] = 1;
    expect(() => decodeStream(bytes.buffer)).toThrow(/Compressed/);
  });
});

describe("toAdminError", () => {
  it("keeps the transport code when the message has no Connect body", () => {
    const err = Object.assign(new Error("offline"), { code: "OFFLINE" });
    expect(toAdminError(err).code).toBe("OFFLINE");
  });

  it("treats any HTTP 409 as aborted, even without a Connect body", () => {
    const err = Object.assign(new Error("API 409: <html>Conflict</html>"), {
      code: "API_VALIDATION",
    });
    expect(toAdminError(err).code).toBe("aborted");
  });

  it("recovers the Connect code embedded in the message", () => {
    const err = new Error(
      'API 403: {"code":"permission_denied","message":"x"}',
    );
    expect(toAdminError(err).code).toBe("permission_denied");
  });
});
