import { describe, it, expect } from "vitest";
import { friendlyError } from "../../services/friendly.js";
import { toAdminError } from "../../services/errors.js";
import { translator } from "../../i18n/index.js";

const t = translator("en");

function apiError(code: string, message: string) {
  return Object.assign(new Error(message), { code });
}

describe("friendlyError", () => {
  it("names the last-owner rule for FailedPrecondition about at least one owner", () => {
    const err = apiError(
      "API_VALIDATION",
      'API 400: {"code":"failed_precondition","message":"partition must keep at least one owner"}',
    );
    expect(friendlyError(err, t)).toBe(
      "A partition must keep at least one owner.",
    );
  });

  it("does not call every precondition mentioning an owner the last-owner rule", () => {
    const err = apiError(
      "API_VALIDATION",
      'API 400: {"code":"failed_precondition","message":"owner profile is suspended"}',
    );
    expect(friendlyError(err, t)).toBe(
      "That change isn't allowed in this partition's current state.",
    );
  });

  it("explains an owner-grant refusal", () => {
    const err = apiError(
      "API_FORBIDDEN",
      'API 403: {"code":"permission_denied","message":"only an owner may grant or revoke the owner role"}',
    );
    expect(friendlyError(err, t)).toBe(
      "Only an owner can give or take the owner role.",
    );
  });

  it("keeps the general permission message otherwise", () => {
    const err = apiError(
      "API_FORBIDDEN",
      'API 403: {"code":"permission_denied","message":"no"}',
    );
    expect(friendlyError(err, t)).toBe("You don't have permission to do that.");
  });

  it("recovers the code from a body the runtime truncated", () => {
    const long = "x".repeat(300);
    const body = `{"code":"failed_precondition","message":"a partition must keep at least one owner ${long}"}`;
    const err = apiError("API_VALIDATION", `API 400: ${body.slice(0, 200)}`);
    expect(toAdminError(err).code).toBe("failed_precondition");
    expect(friendlyError(err, t)).toBe(
      "A partition must keep at least one owner.",
    );
  });

  it("maps bare runtime codes", () => {
    expect(
      friendlyError(apiError("API_VALIDATION", "API 400: <html>"), t),
    ).toBe(
      "The server rejected that. Check the contact and roles, then try again.",
    );
    expect(friendlyError(apiError("API_NOT_FOUND", "API 404: gone"), t)).toBe(
      "That person or partition no longer exists. Refresh and try again.",
    );
    expect(friendlyError(apiError("API_UNAUTHORIZED", "API 401"), t)).toBe(
      "Your session has ended. Sign in again.",
    );
    expect(friendlyError(apiError("API_SERVER_ERROR", "API 502"), t)).toBe(
      "Something went wrong. Please try again.",
    );
  });
});
