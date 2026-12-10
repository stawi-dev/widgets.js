import { describe, it, expect, vi, beforeEach } from "vitest";
import { act } from "@testing-library/react";
import { createAuthRuntime } from "@stawi/auth-runtime";
import { mount, type MountHandle, type MountOptions } from "../index.js";
import { fakeRuntime } from "./helpers/fake-runtime.js";

vi.mock("@stawi/auth-runtime", async () => {
  const actual = await vi.importActual<typeof import("@stawi/auth-runtime")>(
    "@stawi/auth-runtime",
  );
  return {
    ...actual,
    createAuthRuntime: vi.fn(() => fakeRuntime({ state: "unauthenticated" })),
  };
});

const API = "https://api.stawi.org";

async function mountInAct(options: MountOptions): Promise<MountHandle> {
  let handle!: MountHandle;
  await act(async () => {
    handle = mount(options);
  });
  return handle;
}

function host(): HTMLElement {
  return document.querySelector("[data-stawi-admin]") as HTMLElement;
}

describe("mount", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    vi.mocked(createAuthRuntime).mockClear();
  });

  it("renders into a shadow root on the target with the widget styles", async () => {
    const target = document.createElement("div");
    document.body.appendChild(target);
    const handle = await mountInAct({
      apiBaseUrl: API,
      installationId: "inst-1",
      target,
      theme: "dark",
    });
    expect(target.contains(host())).toBe(true);
    expect(host().getAttribute("data-theme")).toBe("dark");
    const shadow = host().shadowRoot!;
    expect(shadow.querySelector("style")!.textContent).toContain(".adm-root");
    expect(shadow.textContent).toContain("Sign in");
    expect(handle.version).toBeTypeOf("string");
    expect(handle.getAuthState()).toBe("unauthenticated");
    act(() => handle.unmount());
  });

  it("builds its own runtime with the gateway and installation, and destroys it", async () => {
    const handle = await mountInAct({
      apiBaseUrl: API,
      installationId: "inst-1",
      idpBaseUrl: "https://accounts.stawi.org",
    });
    expect(createAuthRuntime).toHaveBeenCalledWith(
      expect.objectContaining({
        clientId: "inst-1",
        installationId: "inst-1",
        apiBaseUrl: API,
        idpBaseUrl: "https://accounts.stawi.org",
      }),
    );
    const runtime = vi.mocked(createAuthRuntime).mock.results[0]!.value;
    act(() => handle.unmount());
    expect(host()).toBeNull();
    expect(runtime.destroy).toHaveBeenCalled();
  });

  it("reuses a host runtime and leaves it alive on unmount", async () => {
    const runtime = fakeRuntime({ state: "unauthenticated" });
    const handle = await mountInAct({ apiBaseUrl: API, runtime });
    expect(createAuthRuntime).not.toHaveBeenCalled();
    act(() => handle.unmount());
    expect(runtime.destroy).not.toHaveBeenCalled();
  });

  it("refuses to mount without a runtime or an installation id", () => {
    expect(() => mount({ apiBaseUrl: API })).toThrow(/installationId/);
  });

  it("writes host tokens safely and appends host css", async () => {
    const handle = await mountInAct({
      apiBaseUrl: API,
      runtime: fakeRuntime({ state: "unauthenticated" }),
      tokens: { colorPrimary: "#0a7", radius: "1px} :host{display:none" },
      css: ".adm-root{outline:1px solid red}",
    });
    const css = Array.from(host().shadowRoot!.querySelectorAll("style"))
      .map((s) => s.textContent)
      .join("\n");
    expect(css).toContain("--aiw-primary: #0a7;");
    expect(css).not.toContain("display:none");
    expect(css).toContain("outline:1px solid red");
    act(() => handle.unmount());
  });
});
