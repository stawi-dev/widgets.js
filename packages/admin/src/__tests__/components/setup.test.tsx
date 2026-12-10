import { describe, it, expect, vi } from "vitest";
import {
  render,
  screen,
  fireEvent,
  within,
  waitFor,
} from "@testing-library/react";
import { AdminRoot } from "../../components/AdminRoot.js";
import { RpcFailure } from "../helpers/fake-runtime.js";
import {
  CHECKOUT_MANIFEST,
  OPPORTUNITIES_MANIFEST,
  setupWorld,
} from "../helpers/setup-world.js";
import tenancyManifest from "../fixtures/tenancy-manifest.json";

const API = "https://api.stawi.org";

function open(runtime: ReturnType<typeof setupWorld>) {
  render(<AdminRoot runtime={runtime} apiBaseUrl={API} initialView="setup" />);
}

async function badgeFor(title: string) {
  const button = await screen.findByRole("button", { name: title });
  const id = button.getAttribute("aria-describedby")!;
  return () =>
    button.ownerDocument.getElementById(id.split(" ")[0]!)!.textContent;
}

async function openWizard(
  runtime: ReturnType<typeof setupWorld>,
  title = "Partition",
) {
  open(runtime);
  fireEvent.click(await screen.findByRole("button", { name: title }));
  return screen.findByRole("heading", { name: title, level: 3 });
}

const last = <T,>(xs: T[]): T => xs[xs.length - 1]!;

const calls = (rt: ReturnType<typeof setupWorld>, rpc: string) =>
  rt.calls.filter((c) => c.rpc === rpc);

describe("setup checklist", () => {
  it("lists wizards by service with their check state", async () => {
    const runtime = setupWorld({
      manifests: [tenancyManifest, OPPORTUNITIES_MANIFEST, CHECKOUT_MANIFEST],
    });
    open(runtime);

    expect(
      await screen.findByRole("heading", { name: "Tenancy" }),
    ).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Opportunities" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Checkout" })).toBeTruthy();

    const partition = await badgeFor("Partition");
    const alerts = await badgeFor("Job alerts");
    const methods = await badgeFor("Payment methods");
    await waitFor(() => expect(partition()).toBe("Needs setup"));
    await waitFor(() => expect(alerts()).toBe("Complete"));
    await waitFor(() => expect(methods()).toBe("Error"));
    expect(screen.getByText("Add a primary colour")).toBeTruthy();
    expect(screen.getByText("1 of 3 complete")).toBeTruthy();

    expect(calls(runtime, "ListAdminManifests")[0]!.body).toEqual({
      partitionId: "acme",
    });
    const check = calls(runtime, "CheckAlerts")[0]!;
    expect(check.url).toBe(
      `${API}/opportunities/opportunities.v1.OpportunitiesService/CheckAlerts`,
    );
    expect(check.body).toEqual({ partitionId: "acme" });
  });

  it("hides PLATFORM wizards from a partition admin and shows them to an operator", async () => {
    const admin = setupWorld({ manifests: [CHECKOUT_MANIFEST] });
    const { unmount } = render(
      <AdminRoot runtime={admin} apiBaseUrl={API} initialView="setup" />,
    );
    await screen.findByRole("button", { name: "Payment methods" });
    expect(
      screen.queryByRole("button", { name: "Platform account" }),
    ).toBeNull();
    unmount();

    const operator = setupWorld({
      manifests: [CHECKOUT_MANIFEST],
      roles: ["internal"],
      claims: { sub: "op", partition_id: "acme" },
    });
    render(
      <AdminRoot runtime={operator} apiBaseUrl={API} initialView="setup" />,
    );
    expect(
      await screen.findByRole("button", { name: "Platform account" }),
    ).toBeTruthy();
  });

  it("refuses a manifest from a newer schema", async () => {
    open(
      setupWorld({
        manifests: [
          { ...CHECKOUT_MANIFEST, schemaVersion: 2 },
          tenancyManifest,
        ],
      }),
    );
    expect(
      await screen.findByText(
        "Update the admin to set up Checkout: it needs a newer version of this console.",
      ),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Partition" })).toBeTruthy();
  });

  it("shows an empty state and a retryable error", async () => {
    let fail = true;
    const runtime = setupWorld({
      routes: {
        ListAdminManifests: () => {
          if (fail) throw new RpcFailure("unavailable", "down", 503);
          return { manifests: [] };
        },
      },
    });
    open(runtime);
    const alert = await screen.findByRole("alert");
    fail = false;
    fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(/Nothing to set up/)).toBeTruthy();
  });
});

describe("partition wizard (real tenancy manifest)", () => {
  it("loads Details bound by id, saves id+version, and re-runs the check", async () => {
    const runtime = setupWorld();
    await openWizard(runtime);
    const steps = screen.getByRole("list", { name: "Steps" });
    expect(
      within(steps)
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual(["1Details", "2Branding", "3Locale and currencies"]);

    const name = (await screen.findByLabelText("Name")) as HTMLInputElement;
    expect(last(calls(runtime, "GetPartition")).body).toEqual({ id: "acme" });
    expect(name.value).toBe("Acme Farms");
    const checksBefore = calls(runtime, "CheckPartitionSetup").length;

    fireEvent.change(name, { target: { value: "Acme Fresh" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Saved.")).toBeTruthy();
    expect(calls(runtime, "UpdatePartition")[0]!.body).toEqual({
      id: "acme",
      name: "Acme Fresh",
      description: "Fresh produce from Nakuru",
      version: 3,
    });
    await waitFor(() =>
      expect(calls(runtime, "CheckPartitionSetup").length).toBe(
        checksBefore + 1,
      ),
    );
  });

  it("validates Branding on the client and sends only its property keys", async () => {
    const runtime = setupWorld();
    await openWizard(runtime);
    fireEvent.click(screen.getByRole("button", { name: /Branding/ }));
    const brand = (await screen.findByLabelText(
      "Branding name",
    )) as HTMLInputElement;
    expect(brand.value).toBe("Acme");

    fireEvent.change(brand, { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("Branding primary colour"), {
      target: { value: "green" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getAllByText("This field is required.").length).toBe(1);
    expect(
      screen.getByText("Enter a colour as #rrggbb, like #1f5f8b."),
    ).toBeTruthy();
    expect(brand.getAttribute("aria-invalid")).toBe("true");
    expect(calls(runtime, "UpdatePartition")).toHaveLength(0);

    fireEvent.change(brand, { target: { value: "Acme Fresh" } });
    fireEvent.change(screen.getByLabelText("Branding primary colour"), {
      target: { value: "#0B6E4F" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("Saved.");
    expect(calls(runtime, "UpdatePartition")[0]!.body).toEqual({
      id: "acme",
      name: "Acme Farms",
      description: "Fresh produce from Nakuru",
      version: 3,
      properties: {
        branding_name: "Acme Fresh",
        branding_primary_colour: "#0B6E4F",
      },
    });
    await waitFor(() =>
      expect(
        screen.getByText("Complete", { selector: ".adm-badge" }),
      ).toBeTruthy(),
    );
  });

  it("shows a version conflict with a Reload that fetches the latest", async () => {
    const runtime = setupWorld();
    await openWizard(runtime);
    const name = (await screen.findByLabelText("Name")) as HTMLInputElement;
    runtime.partition.version = 9;
    runtime.partition.name = "Renamed elsewhere";
    fireEvent.change(name, { target: { value: "Mine" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Someone else changed this; reload.");
    fireEvent.click(within(alert).getByRole("button", { name: "Reload" }));
    await waitFor(() =>
      expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe(
        "Renamed elsewhere",
      ),
    );
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Mine" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("Saved.");
    expect(last(calls(runtime, "UpdatePartition")).body.version).toBe(9);
  });

  it("shows a server field error against its field", async () => {
    const runtime = setupWorld({
      routes: {
        UpdatePartition: () => {
          throw new RpcFailure(
            "invalid_argument",
            "invalid partition properties: support_url must be an https URL",
          );
        },
      },
    });
    await openWizard(runtime);
    fireEvent.click(screen.getByRole("button", { name: /Branding/ }));
    const url = await screen.findByLabelText("Support url");
    fireEvent.change(screen.getByLabelText("Branding primary colour"), {
      target: { value: "#000000" },
    });
    fireEvent.change(url, { target: { value: "http://acme.example/help" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    const msg = await screen.findByText("Support url must be an https URL");
    expect(url.getAttribute("aria-describedby")).toContain(msg.id);
    expect(url.getAttribute("aria-invalid")).toBe("true");
  });

  it("edits the ordered currency list and the default currency", async () => {
    const runtime = setupWorld();
    await openWizard(runtime);
    fireEvent.click(
      screen.getByRole("button", { name: /Locale and currencies/ }),
    );
    const add = await screen.findByLabelText("Add to Currencies");
    fireEvent.change(add, { target: { value: "USD" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    fireEvent.click(screen.getByRole("button", { name: "Move USD up" }));
    fireEvent.change(screen.getByLabelText("Default currency"), {
      target: { value: "USD" },
    });
    fireEvent.change(screen.getByLabelText("Locale"), {
      target: { value: "sw-KE" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("Saved.");
    expect(calls(runtime, "UpdatePartition")[0]!.body.properties).toEqual({
      locale: "sw-KE",
      currencies: ["USD", "KES"],
      default_currency: "USD",
    });
  });
});

const DEMO = {
  schemaVersion: 1,
  service: "service_demo",
  audiencePath: "/demo",
  wizards: [
    {
      id: "all",
      title: "Every field",
      scope: "PARTITION",
      steps: [
        {
          id: "one",
          title: "One",
          load: { procedure: "/demo.v1.DemoService/GetSettings" },
          save: { procedure: "/demo.v1.DemoService/SaveSettings" },
          actions: [
            { procedure: "/demo.v1.DemoService/SendTest", label: "Send test" },
            {
              procedure: "/demo.v1.DemoService/GoLive",
              label: "Go live",
              reauth: true,
            },
          ],
          fields: [
            { path: "title", type: "TEXT", help: "Shown at the top" },
            { path: "contact_email", type: "EMAIL" },
            { path: "site", type: "URL" },
            { path: "colour", type: "COLOUR" },
            { path: "locale", type: "LOCALE" },
            { path: "currency", type: "CURRENCY" },
            { path: "mode", type: "ENUM", options: ["SANDBOX", "LIVE"] },
            { path: "enabled", type: "BOOL" },
            { path: "limit", type: "NUMBER" },
            {
              path: "order",
              type: "ORDERED_LIST",
              options: ["MPESA", "CARD", "BANK"],
            },
            { path: "alert_contacts", type: "CONTACT" },
            { path: "body", type: "TEMPLATE_BODY" },
            { path: "credentials.api_key", type: "SECRET" },
          ],
        },
      ],
    },
  ],
};

describe("field types, secrets and actions", () => {
  function demoWorld(extra: { authTime?: number } = {}) {
    return setupWorld({
      ...extra,
      manifests: [DEMO],
      routes: {
        GetSettings: () => ({
          data: {
            id: "s1",
            version: 1,
            title: "Hello",
            colour: "#123456",
            mode: "LIVE",
            enabled: true,
            limit: 5,
            order: ["CARD"],
            alert_contacts: ["c1"],
            body: "Hi {{name}}",
            credentials: { api_key: { set: true, updatedAt: "2026-12-01" } },
          },
        }),
        SaveSettings: (b) => ({ data: { ...b } }),
        SendTest: () => ({ message: "Test sent to ann@acme.co" }),
        GoLive: () => ({ result: { state: "COMPLETE", message: "Live" } }),
      },
    });
  }

  it("renders a control per type, prefilled from the load", async () => {
    const runtime = demoWorld();
    await openWizard(runtime, "Every field");
    expect(
      ((await screen.findByLabelText("Title")) as HTMLInputElement).value,
    ).toBe("Hello");
    expect(screen.getByText("Shown at the top")).toBeTruthy();
    expect(
      (screen.getByLabelText("Contact email") as HTMLInputElement).type,
    ).toBe("email");
    expect((screen.getByLabelText("Site") as HTMLInputElement).type).toBe(
      "url",
    );
    expect(
      (screen.getByLabelText("Colour picker") as HTMLInputElement).type,
    ).toBe("color");
    expect((screen.getByLabelText("Colour") as HTMLInputElement).value).toBe(
      "#123456",
    );
    expect(screen.getByLabelText("Currency").tagName).toBe("SELECT");
    expect((screen.getByLabelText("Mode") as HTMLSelectElement).value).toBe(
      "LIVE",
    );
    expect((screen.getByLabelText("Enabled") as HTMLInputElement).checked).toBe(
      true,
    );
    expect((screen.getByLabelText("Limit") as HTMLInputElement).type).toBe(
      "number",
    );
    expect(screen.getByLabelText("Add to Order").tagName).toBe("SELECT");
    expect(
      screen.getByRole("list", { name: "Alert contacts" }).textContent,
    ).toContain("c1");
    expect(screen.getByLabelText("Body").tagName).toBe("TEXTAREA");
    expect(calls(runtime, "GetSettings")[0]!.url).toBe(
      `${API}/demo/demo.v1.DemoService/GetSettings`,
    );
    expect(calls(runtime, "GetSettings")[0]!.body).toEqual({
      partitionId: "acme",
    });
  });

  it("never prefills a secret, sends it once, then clears it", async () => {
    const runtime = demoWorld();
    await openWizard(runtime, "Every field");
    const secret = (await screen.findByLabelText(
      "Api key",
    )) as HTMLInputElement;
    expect(secret.type).toBe("password");
    expect(secret.value).toBe("");
    expect(screen.getByText("Set")).toBeTruthy();

    fireEvent.change(secret, { target: { value: "sk_live_123" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("Saved.");
    const first = calls(runtime, "SaveSettings")[0]!.body;
    expect(first.credentials).toEqual({ api_key: "sk_live_123" });
    expect(first).toMatchObject({
      partitionId: "acme",
      id: "s1",
      version: 1,
      order: ["CARD"],
      limit: 5,
    });
    expect((screen.getByLabelText("Api key") as HTMLInputElement).value).toBe(
      "",
    );

    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls(runtime, "SaveSettings")).toHaveLength(2));
    expect(calls(runtime, "SaveSettings")[1]!.body.credentials).toBeUndefined();
  });

  it("runs an action and shows its message", async () => {
    const runtime = demoWorld();
    await openWizard(runtime, "Every field");
    fireEvent.click(await screen.findByRole("button", { name: "Send test" }));
    expect(await screen.findByText("Test sent to ann@acme.co")).toBeTruthy();
    expect(calls(runtime, "SendTest")[0]!.body).toEqual({
      partitionId: "acme",
    });
  });

  it("runs a reauth action at once when the login is recent", async () => {
    const runtime = demoWorld();
    await openWizard(runtime, "Every field");
    fireEvent.click(await screen.findByRole("button", { name: "Go live" }));
    expect(await screen.findByText("Live")).toBeTruthy();
    expect(calls(runtime, "GoLive")).toHaveLength(1);
    expect(runtime.reauthenticate).not.toHaveBeenCalled();
    expect(screen.queryByRole("group", { name: /Sign in again/ })).toBeNull();
  });

  it("asks for a fresh sign-in before showing a sensitive step", async () => {
    const runtime = demoWorld({
      authTime: Math.floor(Date.now() / 1000) - 600,
    });
    await openWizard(runtime, "Every field");
    const prompt = await screen.findByRole("group", {
      name: "Sign in again to continue",
    });
    expect(prompt.textContent).toMatch(/last 5 minutes/);
    // Nothing to cancel here, so Escape must not close a surrounding panel.
    expect(prompt.hasAttribute("data-no-escape")).toBe(true);
    expect(within(prompt).queryByRole("button", { name: "Cancel" })).toBeNull();
    expect(screen.queryByLabelText("Title")).toBeNull();
    expect(screen.queryByRole("button", { name: "Go live" })).toBeNull();
    expect(calls(runtime, "GetSettings")).toHaveLength(0);
    const signIn = within(prompt).getByRole("button", {
      name: "Sign in again",
    });
    expect(signIn.ownerDocument.activeElement).toBe(signIn);

    fireEvent.click(signIn);
    expect(
      ((await screen.findByLabelText("Title")) as HTMLInputElement).value,
    ).toBe("Hello");
    expect(runtime.reauthenticate).toHaveBeenCalledWith({ maxAge: 300 });
    expect(screen.queryByRole("group", { name: /Sign in again/ })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Go live" }));
    expect(await screen.findByText("Live")).toBeTruthy();
    expect(runtime.reauthenticate).toHaveBeenCalledTimes(1);
  });

  it("asks before showing a sensitive step when the login age is unknown", async () => {
    const runtime = demoWorld({ authTime: undefined });
    await openWizard(runtime, "Every field");
    expect(
      await screen.findByRole("group", { name: "Sign in again to continue" }),
    ).toBeTruthy();
    expect(screen.queryByLabelText("Title")).toBeNull();
  });

  it("keeps the prompt and explains when the sign-in fails", async () => {
    const runtime = demoWorld({ authTime: undefined });
    vi.mocked(runtime.reauthenticate).mockRejectedValueOnce(
      Object.assign(new Error("sessionStorage unavailable"), {
        code: "OAUTH_REDIRECT_STORAGE_MISSING",
      }),
    );
    await openWizard(runtime, "Every field");
    const prompt = await screen.findByRole("group", {
      name: "Sign in again to continue",
    });
    fireEvent.click(
      within(prompt).getByRole("button", { name: "Sign in again" }),
    );
    expect((await within(prompt).findByRole("alert")).textContent).toBeTruthy();
    expect(screen.queryByLabelText("Title")).toBeNull();
  });

  it("does not ask for a step with nothing sensitive", async () => {
    const runtime = setupWorld({
      authTime: Math.floor(Date.now() / 1000) - 600,
    });
    await openWizard(runtime);
    expect(await screen.findByLabelText("Name")).toBeTruthy();
    expect(screen.queryByRole("group", { name: /Sign in again/ })).toBeNull();
  });

  it("still asks at submit when the login went stale while the form was open", async () => {
    const runtime = demoWorld();
    await openWizard(runtime, "Every field");
    await screen.findByLabelText("Title");
    vi.mocked(runtime.getLoginAge).mockReturnValue(600);
    fireEvent.click(screen.getByRole("button", { name: "Go live" }));
    const prompt = await screen.findByRole("group", {
      name: "Sign in again to go live",
    });
    fireEvent.click(within(prompt).getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(screen.queryByRole("group", { name: /Sign in again/ })).toBeNull(),
    );
    expect(calls(runtime, "GoLive")).toHaveLength(0);
    expect(screen.getByLabelText("Title")).toBeTruthy();
  });

  it("treats a save carrying a typed secret as sensitive", async () => {
    const runtime = demoWorld();
    await openWizard(runtime, "Every field");
    await screen.findByLabelText("Title");
    vi.mocked(runtime.getLoginAge).mockReturnValue(600);

    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("Saved.");
    expect(runtime.reauthenticate).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Api key"), {
      target: { value: "sk_live_123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    const prompt = await screen.findByRole("group", {
      name: "Sign in again to save settings",
    });
    expect(calls(runtime, "SaveSettings")).toHaveLength(1);
    fireEvent.click(
      within(prompt).getByRole("button", { name: "Sign in again" }),
    );
    await waitFor(() => expect(calls(runtime, "SaveSettings")).toHaveLength(2));
    expect(calls(runtime, "SaveSettings")[1]!.body.credentials).toEqual({
      api_key: "sk_live_123",
    });
  });

  it("a second sensitive call settles the first prompt instead of stranding it", async () => {
    const runtime = demoWorld();
    await openWizard(runtime, "Every field");
    await screen.findByLabelText("Title");
    vi.mocked(runtime.getLoginAge).mockReturnValue(600);

    fireEvent.click(screen.getByRole("button", { name: "Go live" }));
    await screen.findByRole("group", { name: "Sign in again to go live" });
    fireEvent.change(screen.getByLabelText("Api key"), {
      target: { value: "sk_live_123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    const prompt = await screen.findByRole("group", {
      name: "Sign in again to save settings",
    });
    expect(
      screen.queryByRole("group", { name: "Sign in again to go live" }),
    ).toBeNull();
    await waitFor(() =>
      expect(
        (screen.getByRole("button", { name: "Go live" }) as HTMLButtonElement)
          .disabled,
      ).toBe(false),
    );
    fireEvent.click(
      within(prompt).getByRole("button", { name: "Sign in again" }),
    );
    await screen.findByText("Saved.");
    expect(calls(runtime, "GoLive")).toHaveLength(0);
    expect(runtime.reauthenticate).toHaveBeenCalledTimes(1);
  });

  it("signs in again and retries once when the server wants a fresh login", async () => {
    const runtime = demoWorld();
    let refusals = 1;
    runtime.routes.SaveSettings = (b) => {
      if (refusals-- > 0) {
        throw new RpcFailure(
          "unauthenticated",
          "fresh login required (max_age=300)",
          401,
        );
      }
      return { data: { ...b } };
    };
    await openWizard(runtime, "Every field");
    await screen.findByLabelText("Title");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    const prompt = await screen.findByRole("group", {
      name: /Sign in again/,
    });
    fireEvent.click(
      within(prompt).getByRole("button", { name: "Sign in again" }),
    );
    await screen.findByText("Saved.");
    expect(runtime.reauthenticate).toHaveBeenCalledTimes(1);
    expect(calls(runtime, "SaveSettings")).toHaveLength(2);
  });

  it("explains when the server still wants a fresh login after the retry", async () => {
    const runtime = demoWorld();
    runtime.routes.SaveSettings = () => {
      throw new RpcFailure(
        "unauthenticated",
        "fresh login required (max_age=300)",
        401,
      );
    };
    await openWizard(runtime, "Every field");
    await screen.findByLabelText("Title");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    fireEvent.click(
      within(
        await screen.findByRole("group", { name: /Sign in again/ }),
      ).getByRole("button", { name: "Sign in again" }),
    );
    expect((await screen.findByRole("alert")).textContent).toMatch(
      /recent sign-in/,
    );
    expect(calls(runtime, "SaveSettings")).toHaveLength(2);
    expect(runtime.reauthenticate).toHaveBeenCalledTimes(1);
  });

  it("reloads after a save that echoes no data, keeping id and version", async () => {
    const runtime = demoWorld();
    runtime.routes.SaveSettings = () => ({ success: true });
    await openWizard(runtime, "Every field");
    const title = (await screen.findByLabelText("Title")) as HTMLInputElement;
    fireEvent.change(title, { target: { value: "Changed" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("Saved.");
    await waitFor(() => expect(calls(runtime, "GetSettings")).toHaveLength(2));
    expect(
      ((await screen.findByLabelText("Title")) as HTMLInputElement).value,
    ).toBe("Hello");

    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls(runtime, "SaveSettings")).toHaveLength(2));
    expect(calls(runtime, "SaveSettings")[1]!.body).toMatchObject({
      id: "s1",
      version: 1,
    });
  });

  it("clears a typed secret after a failed save", async () => {
    const runtime = demoWorld();
    runtime.routes.SaveSettings = () => {
      throw new RpcFailure("unavailable", "down", 503);
    };
    await openWizard(runtime, "Every field");
    const secret = (await screen.findByLabelText(
      "Api key",
    )) as HTMLInputElement;
    fireEvent.change(secret, { target: { value: "sk_live_123" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("alert");
    expect((screen.getByLabelText("Api key") as HTMLInputElement).value).toBe(
      "",
    );
  });
});
