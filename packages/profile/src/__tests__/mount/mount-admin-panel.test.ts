import { afterEach, describe, it, expect, vi } from "vitest";
import { act, fireEvent, waitFor, within } from "@testing-library/react";
import type { AuthRuntime } from "@stawi/auth-runtime";
import { mount } from "../../index.js";

function signedInRuntime(roles: string[]): AuthRuntime {
  return {
    version: "test",
    getState: () => "authenticated" as const,
    onAuthStateChange: (cb: (s: "authenticated") => void) => {
      cb("authenticated");
      return () => {};
    },
    onSecurityEvent: () => () => {},
    ensureAuthenticated: vi.fn(),
    logout: vi.fn(),
    fetch: vi.fn(async (url: string) => {
      if (url.endsWith("/user/info"))
        return { sub: "p1", name: "Jane Doe", contacts: [] };
      throw new Error(`unexpected ${url}`);
    }),
    upload: vi.fn(),
    getRoles: vi.fn().mockResolvedValue(roles),
    getClaims: vi.fn().mockResolvedValue({}),
    prefetchDiscovery: vi.fn().mockResolvedValue(undefined),
    destroy: vi.fn(),
  } as unknown as AuthRuntime;
}

const shadow = () =>
  document.querySelector("[data-antinvestor-profile]")!
    .shadowRoot as unknown as HTMLElement;

let handle: ReturnType<typeof mount> | undefined;

afterEach(() => {
  act(() => handle?.unmount());
  handle = undefined;
});

describe("mount({ adminPanel })", () => {
  it("wires the callback to the menu's Admin settings item", async () => {
    document.body.innerHTML = "";
    const adminPanel = vi.fn();
    await act(async () => {
      handle = mount({
        installationId: "inst",
        runtime: signedInRuntime(["admin"]),
        adminPanel,
      });
    });
    const root = await waitFor(() => {
      const s = shadow();
      expect(s).toBeTruthy();
      return s;
    });
    const trigger = await within(root).findByLabelText("Open profile menu");
    await act(async () => fireEvent.click(trigger));
    const item = await within(root).findByRole("button", {
      name: "Admin settings",
    });
    await act(async () => fireEvent.click(item));
    await waitFor(() => expect(adminPanel).toHaveBeenCalledTimes(1));
  });
});
