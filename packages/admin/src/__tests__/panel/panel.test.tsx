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
    fireEvent.click(document.querySelector(".adm-backdrop--panel")!);
    expect(onClose).toHaveBeenCalledTimes(2);
    fireEvent.click(
      within(dialog).getAllByRole("button", { name: "Close" })[0]!,
    );
    expect(onClose).toHaveBeenCalledTimes(3);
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
      fireEvent.click(screen.getByRole("button", { name: "All settings" }));
      expect(split()!.dataset.drill).toBe("list");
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
