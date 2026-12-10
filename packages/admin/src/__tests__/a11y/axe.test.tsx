import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import axe from "axe-core";
import { AdminRoot } from "../../components/AdminRoot.js";
import { world } from "../helpers/world.js";

const API = "https://api.stawi.org";

// A full axe run over a mounted console takes seconds on a busy CI runner.
vi.setConfig({ testTimeout: 20_000 });

async function violations(node: Element) {
  const res = await axe.run(node, {
    rules: {
      // jsdom has no layout, so contrast cannot be computed here.
      "color-contrast": { enabled: false },
    },
  });
  return res.violations.map(
    (v) => `${v.id}: ${v.nodes.map((n) => n.html).join(" | ")}`,
  );
}

describe("accessibility (axe)", () => {
  it("member list, role guide and operator picker", async () => {
    const { container } = render(
      <AdminRoot
        runtime={world({
          roles: ["internal"],
          claims: { sub: "p1", partition_id: "acme" },
        })}
        apiBaseUrl={API}
      />,
    );
    await screen.findByText("Ann Owner");
    await screen.findByLabelText("Partition");
    fireEvent.click(screen.getByText("What can each role do?"));
    expect(await violations(container)).toEqual([]);
  });

  it("invite dialog with validation errors", async () => {
    const { container } = render(
      <AdminRoot runtime={world()} apiBaseUrl={API} />,
    );
    await screen.findByText("Ann Owner");
    fireEvent.click(screen.getByRole("button", { name: "Invite someone" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Send invite" }),
    );
    expect(await violations(container)).toEqual([]);
  });

  it("roles and remove dialogs", async () => {
    const { container } = render(
      <AdminRoot
        runtime={world({ claims: { sub: "p2", partition_id: "acme" } })}
        apiBaseUrl={API}
      />,
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Change roles for Ann Owner" }),
    );
    expect(await violations(container)).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove Bob Member" }));
    expect(await violations(container)).toEqual([]);
  });

  it("sign-in-again prompt inside the remove dialog", async () => {
    const { container } = render(
      <AdminRoot
        runtime={world({ roles: ["owner"], authTime: undefined })}
        apiBaseUrl={API}
      />,
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Remove Ann Owner" }),
    );
    const dialog = screen.getByRole("dialog");
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Remove access" }),
    );
    await within(dialog).findByRole("group", { name: /Sign in again/ });
    expect(await violations(container)).toEqual([]);
  });

  it("sign-in, empty and setup states", async () => {
    const signedOut = render(
      <AdminRoot
        runtime={world({ state: "unauthenticated" })}
        apiBaseUrl={API}
      />,
    );
    await screen.findByRole("button", { name: "Sign in" });
    expect(await violations(signedOut.container)).toEqual([]);
    signedOut.unmount();

    const { container } = render(
      <AdminRoot runtime={world({ members: [] })} apiBaseUrl={API} />,
    );
    await screen.findByText(/No one has access yet/);
    expect(await violations(container)).toEqual([]);
    fireEvent.click(screen.getByRole("link", { name: "Setup" }));
    await screen.findByText("We couldn't load the setup list.");
    expect(await violations(container)).toEqual([]);
  });
});

describe("accessibility (axe): setup", () => {
  async function renderSetup() {
    const { setupWorld, OPPORTUNITIES_MANIFEST } =
      await import("../helpers/setup-world.js");
    const tenancy = (await import("../fixtures/tenancy-manifest.json")).default;
    return render(
      <AdminRoot
        runtime={setupWorld({ manifests: [tenancy, OPPORTUNITIES_MANIFEST] })}
        apiBaseUrl={API}
        initialView="setup"
      />,
    );
  }

  async function openStep(name?: RegExp) {
    fireEvent.click(await screen.findByRole("button", { name: "Partition" }));
    await screen.findByLabelText("Name");
    if (name) fireEvent.click(screen.getByRole("button", { name }));
  }

  it("checklist", async () => {
    const { container } = await renderSetup();
    await screen.findByText("Needs setup");
    expect(await violations(container)).toEqual([]);
  });

  it("wizard details step", async () => {
    const { container } = await renderSetup();
    await openStep();
    expect(await violations(container)).toEqual([]);
  });

  it("branding step with validation errors", async () => {
    const { container } = await renderSetup();
    await openStep(/Branding/);
    await screen.findByLabelText("Branding name");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await violations(container)).toEqual([]);
  });

  it("locale step with the ordered list", async () => {
    const { container } = await renderSetup();
    await openStep(/Locale and currencies/);
    await screen.findByLabelText("Add to Currencies");
    expect(await violations(container)).toEqual([]);
  });
});
