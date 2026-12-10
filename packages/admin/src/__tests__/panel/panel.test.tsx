import { describe, it, expect, vi } from "vitest";
import { useState } from "react";
import {
  render,
  screen,
  fireEvent,
  within,
  waitFor,
} from "@testing-library/react";
import { AdminRoot } from "../../components/AdminRoot.js";
import type { AdminSection } from "../../types.js";
import {
  CHECKOUT_MANIFEST,
  OPPORTUNITIES_MANIFEST,
  setupWorld,
} from "../helpers/setup-world.js";
import tenancyManifest from "../fixtures/tenancy-manifest.json";

const API = "https://api.stawi.org";

const NOTIFY_MANIFEST = {
  schemaVersion: 1,
  service: "service_opportunities",
  audiencePath: "/opportunities",
  wizards: [
    {
      id: "digest",
      title: "Weekly digest",
      scope: "PARTITION",
      section: "Notifications",
      steps: [],
    },
  ],
};

const ALL = [
  tenancyManifest,
  CHECKOUT_MANIFEST,
  OPPORTUNITIES_MANIFEST,
  NOTIFY_MANIFEST,
];

function Panel({
  runtime,
  start = null,
  onClose = () => undefined,
  locale,
}: {
  runtime: ReturnType<typeof setupWorld>;
  start?: AdminSection | null;
  onClose?: () => void;
  locale?: string;
}) {
  const [section, setSection] = useState<AdminSection | null>(start);
  return (
    <AdminRoot
      runtime={runtime}
      apiBaseUrl={API}
      locale={locale}
      mode="panel"
      section={section}
      onSectionChange={setSection}
      onClose={onClose}
    />
  );
}

const nav = (name = "Settings sections") =>
  screen.findByRole("navigation", { name });
const navLabels = async (name?: string) =>
  within(await nav(name))
    .getAllByRole("button")
    .map((b) => b.textContent);
const split = () =>
  document.querySelector(".adm-panel__split") as HTMLElement | null;

describe("settings panel", () => {
  it("is a labelled modal dialog with the sections in order", async () => {
    render(<Panel runtime={setupWorld({ manifests: ALL })} />);
    const dialog = screen.getByRole("dialog", { name: "Admin settings" });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(await navLabels()).toEqual([
      "General",
      "Members & permissions",
      "Authentication",
      "Payments",
      "Notifications",
      "Other settings",
    ]);
  });

  it("closes on Escape, the backdrop and the close button, not on a click inside", async () => {
    const onClose = vi.fn();
    render(
      <Panel runtime={setupWorld({ manifests: ALL })} onClose={onClose} />,
    );
    const dialog = screen.getByRole("dialog", { name: "Admin settings" });
    fireEvent.click(dialog);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
    const backdrop = document.querySelector(".adm-backdrop--panel")!;
    // A drag from inside the panel that ends on the backdrop keeps it open.
    fireEvent.mouseDown(dialog);
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.mouseDown(backdrop);
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(2);
    fireEvent.click(
      within(dialog).getAllByRole("button", { name: "Close" })[0]!,
    );
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it("still closes on Escape and keeps Tab inside once focus falls to the page", async () => {
    const onClose = vi.fn();
    render(
      <Panel runtime={setupWorld({ manifests: ALL })} onClose={onClose} />,
    );
    const dialog = screen.getByRole("dialog", { name: "Admin settings" });
    (document.activeElement as HTMLElement | null)?.blur();
    expect(dialog.contains(document.activeElement)).toBe(false);
    const tab = fireEvent.keyDown(document.body, { key: "Tab" });
    expect(tab).toBe(false); // default prevented
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { name: "Admin settings" }),
    );
    (document.activeElement as HTMLElement).blur();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("does not show a step count for a wizard with no steps", async () => {
    render(<Panel runtime={setupWorld({ manifests: ALL })} start="payments" />);
    const card = (
      await screen.findByRole("button", { name: "Payment methods" })
    ).closest("li")!;
    expect(card.textContent).not.toMatch(/\bsteps?\b/);
  });

  it("maps wizards to sections: service fallback, own section, unknown to Other", async () => {
    render(<Panel runtime={setupWorld({ manifests: ALL })} />);
    // General is first; the tenancy partition wizard lives there.
    expect(
      await screen.findByRole("button", { name: "Partition" }),
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Payment methods" }),
    ).toBeNull();

    fireEvent.click(
      within(await nav()).getByRole("button", { name: "Payments" }),
    );
    expect(
      await screen.findByRole("button", { name: "Payment methods" }),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Partition" })).toBeNull();

    fireEvent.click(
      within(await nav()).getByRole("button", { name: "Notifications" }),
    );
    expect(
      await screen.findByRole("button", { name: "Weekly digest" }),
    ).toBeTruthy();

    fireEvent.click(
      within(await nav()).getByRole("button", { name: "Other settings" }),
    );
    expect(
      await screen.findByRole("button", { name: "Job alerts" }),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Weekly digest" })).toBeNull();
  });

  it("marks the open section with aria-current", async () => {
    render(<Panel runtime={setupWorld({ manifests: ALL })} start="payments" />);
    const current = within(await nav())
      .getAllByRole("button")
      .filter((b) => b.getAttribute("aria-current") === "page");
    expect(current.map((b) => b.textContent)).toEqual(["Payments"]);
    expect(
      await screen.findByRole("heading", { name: /^Payments/, level: 3 }),
    ).toBeTruthy();
  });

  it("shows a calm empty state, not an error, for a section with no wizard", async () => {
    render(
      <Panel runtime={setupWorld({ manifests: ALL })} start="authentication" />,
    );
    expect(
      await screen.findByText("Nothing to configure here yet."),
    ).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("opens a wizard in place and goes back to its section", async () => {
    render(<Panel runtime={setupWorld({ manifests: ALL })} start="general" />);
    fireEvent.click(await screen.findByRole("button", { name: "Partition" }));
    expect(
      await screen.findByRole("heading", { name: "Partition", level: 3 }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "All setup" }));
    expect(
      await screen.findByRole("heading", { name: /^General/, level: 3 }),
    ).toBeTruthy();
  });

  it("puts people and the role guide under Members & permissions", async () => {
    render(<Panel runtime={setupWorld({ manifests: ALL })} start="members" />);
    expect(await screen.findByText("Ann Owner")).toBeTruthy();
    expect(screen.getByText("What can each role do?")).toBeTruthy();
    // No wizard declares the members section, so no extra list.
    expect(screen.queryByText("More member settings")).toBeNull();
  });

  it("keeps the panel open when Escape closes a dialog inside it", async () => {
    const onClose = vi.fn();
    render(
      <Panel
        runtime={setupWorld({ manifests: ALL })}
        start="members"
        onClose={onClose}
      />,
    );
    await screen.findByText("Ann Owner");
    fireEvent.click(screen.getByRole("button", { name: "Invite someone" }));
    const invite = screen.getByRole("dialog", { name: "Invite someone" });
    fireEvent.keyDown(invite, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Invite someone" })).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });

  describe("fresh sign-in prompt", () => {
    const STALE = () => Math.floor(Date.now() / 1000) - 600;
    const KEYS = {
      schemaVersion: 1,
      service: "service_checkout",
      audiencePath: "/checkout",
      wizards: [
        {
          id: "keys",
          title: "Provider keys",
          scope: "PARTITION",
          steps: [
            {
              id: "keys",
              title: "Keys",
              save: { procedure: "/checkout.v1.CheckoutService/SaveKeys" },
              fields: [{ path: "api_key", type: "SECRET" }],
            },
          ],
        },
      ],
    };

    it("Escape on a prompt with no Cancel leaves the panel open", async () => {
      const onClose = vi.fn();
      render(
        <Panel
          runtime={setupWorld({ manifests: [KEYS], authTime: STALE() })}
          start="payments"
          onClose={onClose}
        />,
      );
      fireEvent.click(
        await screen.findByRole("button", { name: "Provider keys" }),
      );
      const prompt = await screen.findByRole("group", {
        name: "Sign in again to continue",
      });
      fireEvent.keyDown(
        within(prompt).getByRole("button", { name: "Sign in again" }),
        { key: "Escape" },
      );
      expect(onClose).not.toHaveBeenCalled();
      expect(
        screen.getByRole("group", { name: "Sign in again to continue" }),
      ).toBeTruthy();
    });

    it("Escape on a cancellable prompt cancels only the prompt", async () => {
      const onClose = vi.fn();
      render(
        <Panel
          runtime={setupWorld({
            manifests: ALL,
            roles: ["owner"],
            authTime: STALE(),
          })}
          start="members"
          onClose={onClose}
        />,
      );
      fireEvent.click(
        await screen.findByRole("button", {
          name: "Change roles for Bob Member",
        }),
      );
      const roles = screen.getByRole("dialog", {
        name: "Roles for Bob Member",
      });
      fireEvent.click(within(roles).getByRole("checkbox", { name: /^Owner/ }));
      const prompt = await within(roles).findByRole("group", {
        name: "Sign in again to continue",
      });
      fireEvent.keyDown(prompt, { key: "Escape" });
      expect(
        await within(roles).findByRole("checkbox", { name: /^Owner/ }),
      ).toBeTruthy();
      expect(screen.getByRole("dialog", { name: "Roles for Bob Member" })).toBe(
        roles,
      );
      expect(onClose).not.toHaveBeenCalled();
    });
  });

  describe("Escape in a wizard", () => {
    async function openPartitionWizard(onClose = vi.fn()) {
      render(
        <Panel
          runtime={setupWorld({ manifests: ALL })}
          start="general"
          onClose={onClose}
        />,
      );
      fireEvent.click(await screen.findByRole("button", { name: "Partition" }));
      const heading = await screen.findByRole("heading", {
        name: "Partition",
        level: 3,
      });
      const name = (await screen.findByLabelText("Name")) as HTMLInputElement;
      await waitFor(() => expect(name.value).toBe("Acme Farms"));
      return { heading, name, onClose };
    }

    it("is left to a text field, so typing Escape there loses nothing", async () => {
      const { name, onClose } = await openPartitionWizard();
      fireEvent.change(name, { target: { value: "Acme Fresh" } });
      fireEvent.keyDown(name, { key: "Escape" });
      expect(onClose).not.toHaveBeenCalled();
      expect(
        screen.queryByRole("dialog", { name: "Discard your changes?" }),
      ).toBeNull();
      expect(screen.getByRole("heading", { name: "Partition", level: 3 }));
      expect(name.value).toBe("Acme Fresh");
    });

    it("goes back to the section list when nothing was typed", async () => {
      const { heading, onClose } = await openPartitionWizard();
      fireEvent.keyDown(heading, { key: "Escape" });
      expect(onClose).not.toHaveBeenCalled();
      const item = await screen.findByRole("button", { name: "Partition" });
      expect(
        screen.queryByRole("heading", { name: "Partition", level: 3 }),
      ).toBeNull();
      expect(document.activeElement).toBe(item);
    });

    it("asks before throwing away typed input", async () => {
      const { heading, name, onClose } = await openPartitionWizard();
      fireEvent.change(name, { target: { value: "Acme Fresh" } });
      fireEvent.keyDown(heading, { key: "Escape" });
      const ask = screen.getByRole("dialog", { name: "Discard your changes?" });

      // Escape in the question only closes the question.
      fireEvent.keyDown(ask, { key: "Escape" });
      expect(
        screen.queryByRole("dialog", { name: "Discard your changes?" }),
      ).toBeNull();
      expect(name.value).toBe("Acme Fresh");

      fireEvent.keyDown(heading, { key: "Escape" });
      fireEvent.click(screen.getByRole("button", { name: "Keep editing" }));
      expect(name.value).toBe("Acme Fresh");

      fireEvent.keyDown(heading, { key: "Escape" });
      fireEvent.click(screen.getByRole("button", { name: "Discard" }));
      expect(
        await screen.findByRole("button", { name: "Partition" }),
      ).toBeTruthy();
      expect(onClose).not.toHaveBeenCalled();
    });

    it("keeps the dirty mark when the current step is clicked again", async () => {
      const { heading, name } = await openPartitionWizard();
      fireEvent.change(name, { target: { value: "Acme Fresh" } });
      fireEvent.click(screen.getByRole("button", { name: /Details/ }));
      expect(name.value).toBe("Acme Fresh");
      fireEvent.keyDown(heading, { key: "Escape" });
      expect(
        screen.getByRole("dialog", { name: "Discard your changes?" }),
      ).toBeTruthy();
    });

    it("forgets the dirty mark when moving to another step", async () => {
      const { name } = await openPartitionWizard();
      fireEvent.change(name, { target: { value: "Acme Fresh" } });
      fireEvent.click(screen.getByRole("button", { name: /Branding/ }));
      const heading = screen.getByRole("heading", {
        name: "Partition",
        level: 3,
      });
      fireEvent.keyDown(heading, { key: "Escape" });
      expect(
        screen.queryByRole("dialog", { name: "Discard your changes?" }),
      ).toBeNull();
      expect(
        await screen.findByRole("button", { name: "Partition" }),
      ).toBeTruthy();
    });

    it("asks on the Back button too", async () => {
      await openPartitionWizard();
      fireEvent.click(screen.getByRole("button", { name: "All setup" }));
      // Nothing typed: straight back.
      fireEvent.click(await screen.findByRole("button", { name: "Partition" }));
      const again = (await screen.findByLabelText("Name")) as HTMLInputElement;
      await waitFor(() => expect(again.value).toBe("Acme Farms"));
      fireEvent.change(again, { target: { value: "Acme Fresh" } });
      fireEvent.click(screen.getByRole("button", { name: "All setup" }));
      expect(
        screen.getByRole("dialog", { name: "Discard your changes?" }),
      ).toBeTruthy();
    });

    it("leaves a [data-no-escape] region alone", async () => {
      const onClose = vi.fn();
      render(
        <Panel runtime={setupWorld({ manifests: ALL })} onClose={onClose} />,
      );
      const region = document.createElement("div");
      region.setAttribute("data-no-escape", "");
      const inner = document.createElement("button");
      region.appendChild(inner);
      document.querySelector(".adm-panel__frame")!.appendChild(region);
      fireEvent.keyDown(inner, { key: "Escape" });
      expect(onClose).not.toHaveBeenCalled();
      region.remove();
    });
  });

  describe("role gating", () => {
    it("shows owners every section", async () => {
      render(
        <Panel runtime={setupWorld({ manifests: ALL, roles: ["owner"] })} />,
      );
      expect(await navLabels()).toHaveLength(6);
    });

    it("gives a platform operator every section and the partition picker", async () => {
      render(
        <Panel
          runtime={setupWorld({
            manifests: ALL,
            roles: ["internal"],
            claims: { sub: "op", partition_id: "acme" },
          })}
        />,
      );
      expect(await navLabels()).toHaveLength(6);
      expect(await screen.findByLabelText("Partition")).toBeTruthy();
    });

    it("shows anyone else only people and the sections the server gave them wizards for", async () => {
      const runtime = setupWorld({
        manifests: [CHECKOUT_MANIFEST],
        roles: ["moderator"],
      });
      render(<Panel runtime={runtime} start="authentication" />);
      await waitFor(async () =>
        expect(await navLabels()).toEqual([
          "Members & permissions",
          "Payments",
        ]),
      );
      // A hidden section cannot be opened by id.
      expect(
        screen.queryByRole("heading", { name: "Authentication", level: 3 }),
      ).toBeNull();
      expect(screen.queryByLabelText("Partition")).toBeNull();
    });
  });

  describe("phone drill-in", () => {
    it("starts on the list and drills into a section and back", async () => {
      render(<Panel runtime={setupWorld({ manifests: ALL })} />);
      await nav();
      expect(split()!.dataset.drill).toBe("list");
      fireEvent.click(
        within(await nav()).getByRole("button", { name: "Payments" }),
      );
      expect(split()!.dataset.drill).toBe("section");
      // The clicked nav button is hidden now; focus moves to the section.
      expect(document.activeElement).toBe(
        document.querySelector(".adm-panel__main"),
      );
      fireEvent.click(screen.getByRole("button", { name: "All settings" }));
      expect(split()!.dataset.drill).toBe("list");
      expect(document.activeElement?.textContent).toBe("Payments");
    });

    it("goes straight to a section opened by id", async () => {
      render(
        <Panel runtime={setupWorld({ manifests: ALL })} start="payments" />,
      );
      await nav();
      expect(split()!.dataset.drill).toBe("section");
    });
  });

  it("speaks Swahili", async () => {
    render(<Panel runtime={setupWorld({ manifests: ALL })} locale="sw" />);
    expect(
      screen.getByRole("dialog", { name: "Mipangilio ya msimamizi" }),
    ).toBeTruthy();
    expect(await navLabels("Sehemu za mipangilio")).toContain("Malipo");
  });
});
