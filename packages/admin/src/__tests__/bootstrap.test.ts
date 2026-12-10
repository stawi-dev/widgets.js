import { describe, it, expect, vi } from "vitest";

vi.mock("../index.js", async () => {
  const actual =
    await vi.importActual<typeof import("../index.js")>("../index.js");
  return { ...actual, mount: vi.fn() };
});

import { autoMount, optionsFromScript } from "../bootstrap.js";
import { mount } from "../index.js";

function script(attrs: Record<string, string>): HTMLScriptElement {
  const s = document.createElement("script");
  for (const [k, v] of Object.entries(attrs)) s.setAttribute(k, v);
  return s;
}

describe("script-tag options", () => {
  it("reads every data attribute", () => {
    expect(
      optionsFromScript(
        script({
          "data-api-base-url": "https://api.stawi.org",
          "data-installation-id": "inst-1",
          "data-idp-base-url": "https://accounts.stawi.org",
          "data-theme": "dark",
          "data-locale": "sw",
          "data-partition-id": "beta",
          "data-sign-in-url": "https://acme.example/",
        }),
      ),
    ).toEqual(
      expect.objectContaining({
        apiBaseUrl: "https://api.stawi.org",
        installationId: "inst-1",
        idpBaseUrl: "https://accounts.stawi.org",
        theme: "dark",
        locale: "sw",
        partitionId: "beta",
        signInUrl: "https://acme.example/",
      }),
    );
  });

  it("defaults the theme to auto and ignores an unknown one", () => {
    const opts = optionsFromScript(
      script({
        "data-api-base-url": "https://api.stawi.org",
        "data-theme": "neon",
      }),
    );
    expect(opts?.theme).toBe("auto");
  });

  it("drops malformed JSON tokens", () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const opts = optionsFromScript(
      script({ "data-api-base-url": "https://x", "data-tokens": "{bad" }),
    );
    expect(opts?.tokens).toBeUndefined();
    expect(err).toHaveBeenCalled();
    err.mockRestore();
  });

  it("returns null quietly for a bare script tag (programmatic use)", () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(optionsFromScript(script({}))).toBeNull();
    expect(err).not.toHaveBeenCalled();
    err.mockRestore();
  });

  it("complains when configured without data-api-base-url", () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(
      optionsFromScript(script({ "data-installation-id": "i" })),
    ).toBeNull();
    expect(err).toHaveBeenCalled();
    err.mockRestore();
  });
});

describe("autoMount", () => {
  it("mounts into the element named by data-target", () => {
    const box = document.createElement("section");
    box.id = "admin-here";
    document.body.appendChild(box);
    autoMount(
      script({
        "data-api-base-url": "https://api.stawi.org",
        "data-installation-id": "inst-1",
        "data-target": "#admin-here",
      }),
    );
    expect(mount).toHaveBeenCalledWith(
      expect.objectContaining({ installationId: "inst-1", target: box }),
    );
  });

  it("does nothing without a script", () => {
    vi.mocked(mount).mockClear();
    autoMount(null);
    expect(mount).not.toHaveBeenCalled();
  });
});
