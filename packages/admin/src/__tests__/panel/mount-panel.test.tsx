import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { act, fireEvent, waitFor, within } from "@testing-library/react";
import { mount, type MountHandle, type MountOptions } from "../../index.js";
import { optionsFromScript } from "../../bootstrap.js";
import { CHECKOUT_MANIFEST, setupWorld } from "../helpers/setup-world.js";
import tenancyManifest from "../fixtures/tenancy-manifest.json";

const API = "https://api.stawi.org";

let handle: MountHandle | undefined;

async function mountPanel(extra: Partial<MountOptions> = {}) {
  await act(async () => {
    handle = mount({
      apiBaseUrl: API,
      runtime: setupWorld({ manifests: [tenancyManifest, CHECKOUT_MANIFEST] }),
      mode: "panel",
      ...extra,
    });
  });
  return handle!;
}

const shadow = () =>
  document.querySelector("[data-stawi-admin]")!
    .shadowRoot as unknown as HTMLElement;
const dialog = () => shadow().querySelector('[role="dialog"]');
const current = () =>
  shadow().querySelector('[aria-current="page"]')?.textContent ?? null;

describe("mount in panel mode", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    history.replaceState(null, "", "/");
  });
  afterEach(() => {
    act(() => handle?.unmount());
    handle = undefined;
  });

  it("starts closed, opens and closes through the handle", async () => {
    const h = await mountPanel();
    expect(dialog()).toBeNull();
    expect(h.isOpen()).toBe(false);

    await act(async () => h.open());
    expect(h.isOpen()).toBe(true);
    expect(dialog()!.getAttribute("aria-modal")).toBe("true");
    expect(document.body.style.overflow).toBe("hidden");

    act(() => h.close());
    expect(h.isOpen()).toBe(false);
    expect(dialog()).toBeNull();
    expect(document.body.style.overflow).toBe("");
  });

  it("opens at a named section, and an unknown one at the list", async () => {
    const h = await mountPanel();
    await act(async () => h.open("payments"));
    await waitFor(() => expect(current()).toBe("Payments"));
    expect(
      shadow().querySelector(".adm-panel__split")!.getAttribute("data-drill"),
    ).toBe("section");
    act(() => h.close());

    await act(async () => h.open("nope"));
    await waitFor(() =>
      expect(
        shadow().querySelector(".adm-panel__split")?.getAttribute("data-drill"),
      ).toBe("list"),
    );
  });

  it("closes on Escape and gives focus back to the opener", async () => {
    const opener = document.createElement("button");
    document.body.appendChild(opener);
    const h = await mountPanel();
    opener.focus();
    await act(async () => h.open());
    // Focus moved into the dialog (the shadow host holds it from outside).
    expect(document.activeElement).not.toBe(opener);
    fireEvent.keyDown(dialog()!, { key: "Escape" });
    expect(h.isOpen()).toBe(false);
    expect(document.activeElement).toBe(opener);
  });

  it("opens from the #stawi-admin hash on load and on change, and clears it on close", async () => {
    history.replaceState(null, "", "/page?x=1#stawi-admin/payments");
    const h = await mountPanel();
    expect(h.isOpen()).toBe(true);
    await waitFor(() => expect(current()).toBe("Payments"));
    act(() => h.close());
    expect(location.hash).toBe("");
    expect(location.search).toBe("?x=1");

    await act(async () => {
      location.hash = "#stawi-admin";
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    expect(h.isOpen()).toBe(true);
  });

  it("keeps the hash on the open section and closes when the hash moves away", async () => {
    const h = await mountPanel();
    await act(async () => h.open());
    expect(location.hash).toBe("#stawi-admin");
    const payments = await waitFor(() =>
      within(shadow()).getByRole("button", { name: "Payments" }),
    );
    await act(async () => fireEvent.click(payments));
    expect(location.hash).toBe("#stawi-admin/payments");

    await act(async () => {
      location.hash = "#pricing";
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    expect(h.isOpen()).toBe(false);
    // Someone else's hash is left as it is.
    expect(location.hash).toBe("#pricing");
  });

  it("writes its hash on a plain page and removes it on close", async () => {
    history.replaceState(null, "", "/page?q=1");
    const h = await mountPanel();
    await act(async () => h.open("members"));
    expect(location.hash).toBe("#stawi-admin/members");
    act(() => h.close());
    expect(location.hash).toBe("");
    expect(location.pathname + location.search).toBe("/page?q=1");
  });

  it("leaves a hash-routed host's hash alone", async () => {
    history.replaceState(null, "", "/app?q=1#/dashboard");
    const h = await mountPanel();
    await act(async () => h.open());
    expect(location.hash).toBe("#/dashboard");
    const payments = await waitFor(() =>
      within(shadow()).getByRole("button", { name: "Payments" }),
    );
    await act(async () => fireEvent.click(payments));
    await waitFor(() => expect(current()).toBe("Payments"));
    expect(location.hash).toBe("#/dashboard");

    // The host's own route change does not close a panel it opened.
    await act(async () => {
      location.hash = "#/orders";
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    expect(h.isOpen()).toBe(true);

    act(() => h.close());
    expect(location.hash).toBe("#/orders");
    expect(location.pathname + location.search).toBe("/app?q=1");
  });

  it("stops following the hash after unmount", async () => {
    const h = await mountPanel();
    act(() => h.unmount());
    handle = undefined;
    location.hash = "#stawi-admin/payments";
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    expect(h.isOpen()).toBe(false);
  });

  it("gives focus back to an opener inside another shadow root", async () => {
    const other = document.createElement("div");
    document.body.appendChild(other);
    const otherShadow = other.attachShadow({ mode: "open" });
    const opener = document.createElement("button");
    otherShadow.appendChild(opener);
    const h = await mountPanel();
    opener.focus();
    expect(otherShadow.activeElement).toBe(opener);
    await act(async () => h.open());
    expect(otherShadow.activeElement).toBeNull();
    act(() => h.close());
    expect(otherShadow.activeElement).toBe(opener);
  });

  it("reports every open and close through onOpenChange, once each", async () => {
    const changes: [boolean, string][] = [];
    const h = await mountPanel({
      onOpenChange: (open) => changes.push([open, location.hash]),
    });
    expect(changes).toEqual([]);

    await act(async () => h.open("payments"));
    await act(async () => h.open("members")); // a section change: not reported
    expect(changes).toEqual([[true, "#stawi-admin/payments"]]);

    // Escape closes; the panel's hash is already gone when the host hears.
    fireEvent.keyDown(dialog()!, { key: "Escape" });
    expect(changes).toEqual([
      [true, "#stawi-admin/payments"],
      [false, ""],
    ]);
    act(() => h.close()); // already closed: nothing more
    expect(changes).toHaveLength(2);

    // The close button and the backdrop report too.
    await act(async () => h.open());
    fireEvent.click(
      within(shadow()).getAllByRole("button", { name: "Close" })[0]!,
    );
    await act(async () => h.open());
    const backdrop = shadow().querySelector(".adm-backdrop--panel")!;
    fireEvent.mouseDown(backdrop);
    fireEvent.click(backdrop);
    expect(changes.map(([open]) => open)).toEqual([
      true,
      false,
      true,
      false,
      true,
      false,
    ]);
  });

  it("reports a hash-opened panel after mount() returns, and keeps a foreign hash on close", async () => {
    history.replaceState(null, "", "/#stawi-admin/payments");
    const seen: [boolean, boolean, string][] = [];
    let admin: MountHandle | undefined;
    let syncCalls = -1;
    await act(async () => {
      admin = mount({
        apiBaseUrl: API,
        runtime: setupWorld({ manifests: [tenancyManifest] }),
        mode: "panel",
        // Uses the handle: only possible once mount() has returned.
        onOpenChange: (open) =>
          seen.push([open, admin!.isOpen(), location.hash]),
      });
      handle = admin;
      syncCalls = seen.length;
    });
    expect(syncCalls).toBe(0);
    expect(seen).toEqual([[true, true, "#stawi-admin/payments"]]);

    await act(async () => {
      location.hash = "#pricing";
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    // Someone else's hash is left as it is, also when the host hears.
    expect(seen[1]).toEqual([false, false, "#pricing"]);
    expect(location.hash).toBe("#pricing");
  });

  it.each([
    ["close()", (h: MountHandle) => h.close(), [true, false], false],
    [
      "close(); open()",
      (h: MountHandle) => (h.close(), h.open()),
      [true, false, true],
      true,
    ],
  ] as const)(
    "keeps reports in order when a hash-opened panel is changed during mount: %s",
    async (_name, change, want, open) => {
      history.replaceState(null, "", "/#stawi-admin");
      const calls: boolean[] = [];
      await act(async () => {
        handle = mount({
          apiBaseUrl: API,
          runtime: setupWorld({ manifests: [tenancyManifest] }),
          mode: "panel",
          onOpenChange: (o) => calls.push(o),
        });
        change(handle);
      });
      expect(calls).toEqual(want);
      expect(handle!.isOpen()).toBe(open);
    },
  );

  it("on a hash-routed host the callback sees the host's own hash at close", async () => {
    history.replaceState(null, "", "/app#/dashboard");
    const seen: [boolean, string][] = [];
    const h = await mountPanel({
      onOpenChange: (open) => seen.push([open, location.hash]),
    });
    await act(async () => h.open("payments"));
    act(() => h.close());
    expect(seen).toEqual([
      [true, "#/dashboard"],
      [false, "#/dashboard"],
    ]);
  });

  it("leaves an inert handle after unmount", async () => {
    const onOpenChange = vi.fn();
    const h = await mountPanel({ onOpenChange });
    await act(async () => h.open());
    act(() => h.unmount());
    handle = undefined;
    expect(onOpenChange.mock.calls).toEqual([[true], [false]]);

    await act(async () => h.open("payments"));
    expect(h.isOpen()).toBe(false);
    expect(location.hash).toBe("");
    expect(document.querySelector("[data-stawi-admin]")).toBeNull();
    act(() => h.close());
    expect(() => h.unmount()).not.toThrow();
    expect(onOpenChange).toHaveBeenCalledTimes(2);
  });

  it("cannot be reopened from the callback that hears the unmount-time false", async () => {
    const calls: boolean[] = [];
    const ref: { h?: MountHandle } = {};
    ref.h = await mountPanel({
      onOpenChange: (open) => {
        calls.push(open);
        if (!open) ref.h!.open("payments");
      },
    });
    await act(async () => ref.h!.open());
    act(() => ref.h!.unmount());
    handle = undefined;
    expect(calls).toEqual([true, false]);
    expect(ref.h.isOpen()).toBe(false);
    expect(location.hash).toBe("");
  });

  it("an inline console is not open after unmount", async () => {
    let h!: MountHandle;
    await act(async () => {
      h = mount({ apiBaseUrl: API, runtime: setupWorld() });
    });
    expect(h.isOpen()).toBe(true);
    act(() => h.unmount());
    expect(h.isOpen()).toBe(false);
    expect(() => h.unmount()).not.toThrow();
  });

  it("still delivers notices queued before unmount, in order", async () => {
    history.replaceState(null, "", "/#stawi-admin");
    const calls: boolean[] = [];
    await act(async () => {
      const h = mount({
        apiBaseUrl: API,
        runtime: setupWorld({ manifests: [tenancyManifest] }),
        mode: "panel",
        onOpenChange: (o) => calls.push(o),
      });
      h.unmount(); // before the mount-time notice's microtask
    });
    expect(calls).toEqual([true, false]);
    expect(location.hash).toBe("");
  });

  it("closes an open panel on unmount: a last false, and its hash goes", async () => {
    const onOpenChange = vi.fn();
    const h = await mountPanel({ onOpenChange });
    await act(async () => h.open("members"));
    expect(location.hash).toBe("#stawi-admin/members");
    act(() => h.unmount());
    handle = undefined;
    expect(onOpenChange.mock.calls).toEqual([[true], [false]]);
    expect(location.hash).toBe("");
    expect(document.body.style.overflow).toBe("");
  });

  it("handles close() called from inside onOpenChange(true)", async () => {
    const calls: boolean[] = [];
    const ref: { admin?: MountHandle } = {};
    ref.admin = await mountPanel({
      onOpenChange: (open) => {
        calls.push(open);
        if (open) ref.admin!.close();
      },
    });
    await act(async () => ref.admin!.open());
    expect(calls).toEqual([true, false]);
    expect(ref.admin.isOpen()).toBe(false);
    expect(dialog()).toBeNull();
    expect(location.hash).toBe("");
  });

  it("never calls onOpenChange in the inline mode", async () => {
    const onOpenChange = vi.fn();
    await act(async () => {
      handle = mount({ apiBaseUrl: API, runtime: setupWorld(), onOpenChange });
    });
    handle!.open("payments");
    handle!.close();
    act(() => handle!.unmount());
    handle = undefined;
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("survives a throwing onOpenChange and stops calling it after unmount", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const onOpenChange = vi.fn(() => {
      throw new Error("host bug");
    });
    const h = await mountPanel({ onOpenChange });
    await act(async () => h.open());
    expect(h.isOpen()).toBe(true);
    expect(dialog()).not.toBeNull();
    expect(err).toHaveBeenCalled();
    // Unmount closes the open panel: one more (throwing) call, then none.
    act(() => h.unmount());
    handle = undefined;
    expect(onOpenChange).toHaveBeenCalledTimes(2);
    h.close();
    expect(onOpenChange).toHaveBeenCalledTimes(2);
    err.mockRestore();
  });

  it("ignores other hashes", async () => {
    history.replaceState(null, "", "/#stawi-administrator");
    const h = await mountPanel();
    expect(h.isOpen()).toBe(false);
  });

  it("opens from elements matching openSelector, at their data-admin-section", async () => {
    document.body.innerHTML =
      '<a class="open-admin" href="/settings" data-admin-section="members"><span>Settings</span></a><button class="other">x</button>';
    const h = await mountPanel({ openSelector: ".open-admin" });
    fireEvent.click(document.querySelector(".other")!);
    expect(h.isOpen()).toBe(false);
    const inner = document.querySelector(".open-admin span")!;
    let prevented = false;
    await act(async () => {
      prevented = !fireEvent.click(inner);
    });
    expect(prevented).toBe(true);
    expect(h.isOpen()).toBe(true);
    await waitFor(() => expect(current()).toBe("Members & permissions"));
  });

  it("ignores clicks inside the panel even when the selector matches its host's ancestor", async () => {
    const wrap = document.createElement("div");
    wrap.className = "wrap";
    wrap.setAttribute("data-admin-section", "payments");
    document.body.appendChild(wrap);
    const h = await mountPanel({ target: wrap, openSelector: ".wrap" });
    await act(async () => h.open("members"));
    await waitFor(() => expect(current()).toBe("Members & permissions"));
    const inside = within(shadow()).getByRole("button", { name: "General" });
    let notPrevented = true;
    await act(async () => {
      notPrevented = fireEvent.click(inside);
    });
    expect(notPrevented).toBe(true);
    expect(current()).toBe("General");
  });

  it("survives an invalid openSelector", async () => {
    const h = await mountPanel({ openSelector: "[[nope" });
    fireEvent.click(document.body);
    expect(h.isOpen()).toBe(false);
  });

  it("stops listening after unmount", async () => {
    const h = await mountPanel({ openSelector: "body" });
    act(() => h.unmount());
    handle = undefined;
    fireEvent.click(document.body);
    expect(h.isOpen()).toBe(false);
  });

  it("leaves the inline console as the default", async () => {
    await act(async () => {
      handle = mount({ apiBaseUrl: API, runtime: setupWorld() });
    });
    expect(handle!.isOpen()).toBe(true);
    await waitFor(() =>
      expect(
        within(shadow()).getByRole("navigation", { name: "Admin" }),
      ).toBeTruthy(),
    );
    expect(dialog()).toBeNull();
  });
});

describe("script-tag panel options", () => {
  it("reads data-mode and data-open-selector", () => {
    const s = document.createElement("script");
    s.setAttribute("data-api-base-url", API);
    s.setAttribute("data-mode", "panel");
    s.setAttribute("data-open-selector", "#admin-link");
    expect(optionsFromScript(s)).toEqual(
      expect.objectContaining({ mode: "panel", openSelector: "#admin-link" }),
    );
    s.setAttribute("data-mode", "sideways");
    expect(optionsFromScript(s)!.mode).toBeUndefined();
  });
});
