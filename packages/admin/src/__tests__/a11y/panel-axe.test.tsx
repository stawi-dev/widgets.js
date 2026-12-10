import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import axe from "axe-core";
import { AdminRoot } from "../../components/AdminRoot.js";
import { CHECKOUT_MANIFEST, setupWorld } from "../helpers/setup-world.js";
import tenancyManifest from "../fixtures/tenancy-manifest.json";

const API = "https://api.stawi.org";

async function violations(node: Element) {
  const res = await axe.run(node, {
    // jsdom has no layout, so contrast cannot be computed here.
    rules: { "color-contrast": { enabled: false } },
  });
  return res.violations.map(
    (v) => `${v.id}: ${v.nodes.map((n) => n.html).join(" | ")}`,
  );
}

describe("accessibility (axe): settings panel", () => {
  it.each([
    ["general", "Partition"],
    ["members", "Ann Owner"],
    ["authentication", "Nothing to configure here yet."],
  ] as const)("open at %s", async (section, ready) => {
    const { container } = render(
      <AdminRoot
        runtime={setupWorld({
          manifests: [tenancyManifest, CHECKOUT_MANIFEST],
          roles: ["internal"],
          claims: { sub: "p1", partition_id: "acme" },
        })}
        apiBaseUrl={API}
        mode="panel"
        section={section}
      />,
    );
    await screen.findByText(ready);
    await screen.findByLabelText("Partition");
    expect(await violations(container)).toEqual([]);
  });
});
