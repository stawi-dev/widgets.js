import { describe, it, expect, vi } from "vitest";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  within,
} from "@testing-library/react";
import { AdminRoot } from "../../components/AdminRoot.js";
import { world } from "../helpers/world.js";

const API = "https://api.stawi.org";

describe("admin shell", () => {
  it("pins a partition admin to the token's partition with no picker", async () => {
    const runtime = world({ roles: ["admin"] });
    render(<AdminRoot runtime={runtime} apiBaseUrl={API} />);
    expect(
      await screen.findByRole("heading", { name: "Acme Farms" }),
    ).toBeTruthy();
    expect(screen.queryByLabelText("Partition")).toBeNull();
    expect(runtime.calls.some((c) => c.rpc === "ListPartition")).toBe(false);
  });

  it("gives a platform operator a partition picker", async () => {
    const runtime = world({
      roles: ["internal"],
      claims: { sub: "op", partition_id: "acme" },
    });
    render(<AdminRoot runtime={runtime} apiBaseUrl={API} />);
    const picker = (await screen.findByLabelText(
      "Partition",
    )) as HTMLSelectElement;
    await screen.findByText("Ann Owner");
    expect(picker.value).toBe("acme");

    fireEvent.change(picker, { target: { value: "beta" } });
    await waitFor(() =>
      expect(
        runtime.calls.some(
          (c) => c.rpc === "ListAccess" && c.body.partitionId === "beta",
        ),
      ).toBe(true),
    );
    expect(
      await screen.findByRole("heading", { name: "Beta Foods" }),
    ).toBeTruthy();
  });

  it("starts an operator on data-partition-id when given", async () => {
    const runtime = world({
      roles: ["internal"],
      claims: { sub: "op", partition_id: "acme" },
    });
    render(<AdminRoot runtime={runtime} apiBaseUrl={API} partitionId="beta" />);
    const picker = (await screen.findByLabelText(
      "Partition",
    )) as HTMLSelectElement;
    await waitFor(() => expect(picker.value).toBe("beta"));
  });

  it("ignores data-partition-id for a non-operator", async () => {
    const runtime = world({ roles: ["admin"] });
    render(<AdminRoot runtime={runtime} apiBaseUrl={API} partitionId="beta" />);
    await screen.findByText("Ann Owner");
    expect(
      runtime.calls
        .filter((c) => c.rpc === "ListAccess")
        .map((c) => c.body.partitionId),
    ).toEqual(["acme"]);
  });

  it("has Users & roles and a Setup section in the navigation", async () => {
    render(<AdminRoot runtime={world()} apiBaseUrl={API} />);
    const nav = await screen.findByRole("navigation", { name: "Admin" });
    const users = screen.getByRole("link", { name: "Users & roles" });
    expect(nav.contains(users)).toBe(true);
    expect(users.getAttribute("aria-current")).toBe("page");
    fireEvent.click(screen.getByRole("link", { name: "Setup" }));
    expect(
      await screen.findByRole("heading", { name: "Setup", level: 3 }),
    ).toBeTruthy();
    // world() has no manifest route, so the checklist settles on its error.
    expect(
      await screen.findByText("We couldn't load the setup list."),
    ).toBeTruthy();
  });

  it("asks a signed-out user to sign in", async () => {
    const runtime = world({ state: "unauthenticated" });
    render(<AdminRoot runtime={runtime} apiBaseUrl={API} />);
    const button = (await screen.findByRole("button", {
      name: "Sign in",
    })) as HTMLButtonElement;
    fireEvent.click(button);
    expect(runtime.ensureAuthenticated).toHaveBeenCalled();
    await waitFor(() => expect(button.disabled).toBe(false));
  });

  it("renders Swahili when asked", async () => {
    render(<AdminRoot runtime={world()} apiBaseUrl={API} locale="sw-KE" />);
    expect(
      await screen.findByRole("link", { name: "Watumiaji na majukumu" }),
    ).toBeTruthy();
  });

  it("shows a retryable error when the caller cannot be read", async () => {
    const runtime = world();
    vi.mocked(runtime.getRoles)
      .mockRejectedValueOnce(new Error("worker gone"))
      .mockResolvedValue(["admin"]);
    render(<AdminRoot runtime={runtime} apiBaseUrl={API} />);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/couldn't load your account/i);
    fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Ann Owner")).toBeTruthy();
  });
});
