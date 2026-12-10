import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  render,
  screen,
  fireEvent,
  within,
  waitFor,
} from "@testing-library/react";
import { AdminRoot } from "../../components/AdminRoot.js";
import { RpcFailure } from "../helpers/fake-runtime.js";
import { world, type Member } from "../helpers/world.js";

const API = "https://api.stawi.org";

function renderAdmin(runtime: ReturnType<typeof world>, extra = {}) {
  return render(
    <AdminRoot
      runtime={runtime}
      apiBaseUrl={API}
      signInUrl="https://acme.example/"
      {...extra}
    />,
  );
}

async function memberRow(name: string) {
  const cell = await screen.findByText(name);
  return cell.closest("tr") as HTMLElement;
}

describe("Users & roles", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("lists members with their names, contacts and roles", async () => {
    const runtime = world();
    renderAdmin(runtime);

    const ann = await memberRow("Ann Owner");
    expect(within(ann).getByText("ann@acme.co")).toBeTruthy();
    expect(within(ann).getByText("Owner")).toBeTruthy();
    expect(
      within(await memberRow("Bob Member")).getByText("Member"),
    ).toBeTruthy();

    const list = runtime.calls.find((c) => c.rpc === "ListAccess")!;
    expect(list.url).toBe(
      `${API}/tenancy/tenancy.v1.TenancyService/ListAccess`,
    );
    expect(list.body).toEqual({ partitionId: "acme" });
    expect(
      await screen.findByRole("heading", { name: "Acme Farms" }),
    ).toBeTruthy();
  });

  it("marks the caller's own row", async () => {
    renderAdmin(world());
    expect(within(await memberRow("Ann Owner")).getByText("You")).toBeTruthy();
  });

  it("shows an empty state", async () => {
    renderAdmin(world({ members: [] }));
    expect(await screen.findByText(/No one has access yet/)).toBeTruthy();
  });

  it("shows a load error with a retry", async () => {
    let fail = true;
    const runtime = world({
      routes: {
        ListAccess: () => {
          if (fail) throw new RpcFailure("unavailable", "down", 503);
          return [{ data: [] }];
        },
      },
    });
    renderAdmin(runtime);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/couldn't load/i);
    fail = false;
    fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(/No one has access yet/)).toBeTruthy();
  });

  it("pages long member lists", async () => {
    const members: Member[] = Array.from({ length: 30 }, (_, i) => ({
      id: `acc${i}`,
      profileId: `p${i}`,
      roles: ["member"],
      name: `Person ${String(i).padStart(2, "0")}`,
    }));
    renderAdmin(world({ members }));
    await screen.findByText("Person 00");
    expect(screen.queryByText("Person 29")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Show more/ }));
    expect(screen.getByText("Person 29")).toBeTruthy();
  });

  describe("invite", () => {
    it("invites by email and shows where to sign in", async () => {
      const runtime = world();
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.assign(navigator, { clipboard: { writeText } });
      renderAdmin(runtime);
      await memberRow("Ann Owner");

      fireEvent.click(screen.getByRole("button", { name: "Invite someone" }));
      const dialog = screen.getByRole("dialog", { name: "Invite someone" });
      fireEvent.change(within(dialog).getByLabelText("Email or phone number"), {
        target: { value: "  cara@acme.co " },
      });
      fireEvent.click(within(dialog).getByRole("checkbox", { name: /^Admin/ }));
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Send invite" }),
      );

      const done = await within(dialog).findByRole("status");
      expect(done.textContent).toContain(
        "cara@acme.co can now sign in at https://acme.example/ with this email",
      );
      const call = runtime.calls.find((c) => c.rpc === "InviteMember")!;
      expect(call.body).toEqual({
        partitionId: "acme",
        contact: "cara@acme.co",
        roles: ["admin"],
      });

      fireEvent.click(within(dialog).getByRole("button", { name: "Copy" }));
      expect(writeText).toHaveBeenCalledWith(
        "cara@acme.co can now sign in at https://acme.example/ with this email",
      );
      expect(await within(dialog).findByText("Copied")).toBeTruthy();

      fireEvent.click(within(dialog).getByRole("button", { name: "Done" }));
      expect(await screen.findByText("cara@acme.co")).toBeTruthy();
    });

    it("says phone number for a phone invite", async () => {
      renderAdmin(world());
      await memberRow("Ann Owner");
      fireEvent.click(screen.getByRole("button", { name: "Invite someone" }));
      const dialog = screen.getByRole("dialog");
      fireEvent.change(within(dialog).getByLabelText("Email or phone number"), {
        target: { value: "+254700000123" },
      });
      fireEvent.click(
        within(dialog).getByRole("checkbox", { name: /^Member/ }),
      );
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Send invite" }),
      );
      const done = await within(dialog).findByRole("status");
      expect(done.textContent).toContain("with this phone number");
    });

    it("defaults the sign-in URL to the host page origin", async () => {
      renderAdmin(world(), { signInUrl: undefined });
      await memberRow("Ann Owner");
      fireEvent.click(screen.getByRole("button", { name: "Invite someone" }));
      const dialog = screen.getByRole("dialog");
      fireEvent.change(within(dialog).getByLabelText("Email or phone number"), {
        target: { value: "dan@acme.co" },
      });
      fireEvent.click(
        within(dialog).getByRole("checkbox", { name: /^Member/ }),
      );
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Send invite" }),
      );
      const done = await within(dialog).findByRole("status");
      expect(done.textContent).toContain(
        `sign in at ${window.location.origin}`,
      );
    });

    it("validates the contact and roles before calling the server", async () => {
      const runtime = world();
      renderAdmin(runtime);
      await memberRow("Ann Owner");
      fireEvent.click(screen.getByRole("button", { name: "Invite someone" }));
      const dialog = screen.getByRole("dialog");
      const send = within(dialog).getByRole("button", { name: "Send invite" });

      fireEvent.click(send);
      expect(
        within(dialog).getByText("Enter an email address or phone number."),
      ).toBeTruthy();
      expect(
        within(dialog).getByText("Choose at least one role."),
      ).toBeTruthy();

      const input = within(dialog).getByLabelText("Email or phone number");
      fireEvent.change(input, { target: { value: "not-a-contact" } });
      fireEvent.click(send);
      expect(
        within(dialog).getByText(
          "Use an email address or a phone number with country code, like +254712345678.",
        ),
      ).toBeTruthy();
      expect(input.getAttribute("aria-invalid")).toBe("true");
      expect(runtime.calls.some((c) => c.rpc === "InviteMember")).toBe(false);
    });

    it("shows a friendly message when the server refuses", async () => {
      const runtime = world({
        routes: {
          InviteMember: () => {
            throw new RpcFailure("permission_denied", "denied", 403);
          },
        },
      });
      renderAdmin(runtime);
      await memberRow("Ann Owner");
      fireEvent.click(screen.getByRole("button", { name: "Invite someone" }));
      const dialog = screen.getByRole("dialog");
      fireEvent.change(within(dialog).getByLabelText("Email or phone number"), {
        target: { value: "eve@acme.co" },
      });
      fireEvent.click(
        within(dialog).getByRole("checkbox", { name: /^Member/ }),
      );
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Send invite" }),
      );
      expect((await within(dialog).findByRole("alert")).textContent).toBe(
        "You don't have permission to do that.",
      );
    });
  });

  describe("owner role gating", () => {
    async function ownerBox(runtime: ReturnType<typeof world>) {
      renderAdmin(runtime);
      await memberRow("Bob Member");
      fireEvent.click(screen.getByRole("button", { name: "Invite someone" }));
      return within(screen.getByRole("dialog")).getByRole("checkbox", {
        name: /^Owner/,
      }) as HTMLInputElement;
    }

    it("disables Owner for an admin who is not an owner", async () => {
      const box = await ownerBox(
        world({ claims: { sub: "p2", partition_id: "acme" } }),
      );
      expect(box.disabled).toBe(true);
      expect(
        screen.getByText("Only an owner can give or take the owner role."),
      ).toBeTruthy();
    });

    it("enables Owner for an owner of the partition", async () => {
      const box = await ownerBox(
        world({ claims: { sub: "p1", partition_id: "acme" } }),
      );
      expect(box.disabled).toBe(false);
    });

    it("enables Owner for a platform operator", async () => {
      const box = await ownerBox(
        world({
          roles: ["internal"],
          claims: { sub: "op", partition_id: "root" },
        }),
      );
      expect(box.disabled).toBe(false);
    });

    it("keeps an existing owner's Owner box locked for a non-owner", async () => {
      renderAdmin(world({ claims: { sub: "p2", partition_id: "acme" } }));
      fireEvent.click(
        await screen.findByRole("button", {
          name: "Change roles for Ann Owner",
        }),
      );
      const box = within(screen.getByRole("dialog")).getByRole("checkbox", {
        name: /^Owner/,
      }) as HTMLInputElement;
      expect(box.checked).toBe(true);
      expect(box.disabled).toBe(true);
    });
  });

  it("changes a member's roles", async () => {
    const runtime = world();
    renderAdmin(runtime);
    fireEvent.click(
      await screen.findByRole("button", {
        name: "Change roles for Bob Member",
      }),
    );
    const dialog = screen.getByRole("dialog", { name: "Roles for Bob Member" });
    fireEvent.click(
      within(dialog).getByRole("checkbox", { name: /^Moderator/ }),
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Save roles" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const call = runtime.calls.find((c) => c.rpc === "SetAccessRoles")!;
    expect(call.body).toEqual({
      accessId: "acc2",
      roles: ["member", "moderator"],
    });
    expect(
      within(await memberRow("Bob Member")).getByText("Moderator"),
    ).toBeTruthy();
  });

  it("refuses to save an empty role set", async () => {
    const runtime = world();
    renderAdmin(runtime);
    fireEvent.click(
      await screen.findByRole("button", {
        name: "Change roles for Bob Member",
      }),
    );
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("checkbox", { name: /^Member/ }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save roles" }));
    expect(within(dialog).getByText("Choose at least one role.")).toBeTruthy();
    expect(runtime.calls.some((c) => c.rpc === "SetAccessRoles")).toBe(false);
  });

  it("explains the last-owner rule when the server refuses", async () => {
    const runtime = world({
      routes: {
        SetAccessRoles: () => {
          throw new RpcFailure(
            "failed_precondition",
            "a partition must keep at least one active owner",
          );
        },
      },
    });
    renderAdmin(runtime);
    fireEvent.click(
      await screen.findByRole("button", { name: "Change roles for Ann Owner" }),
    );
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("checkbox", { name: /^Owner/ }));
    fireEvent.click(within(dialog).getByRole("checkbox", { name: /^Admin/ }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save roles" }));
    expect((await within(dialog).findByRole("alert")).textContent).toBe(
      "A partition must keep at least one owner.",
    );
  });

  it("removes access only after confirming", async () => {
    const runtime = world();
    renderAdmin(runtime);
    fireEvent.click(
      await screen.findByRole("button", { name: "Remove Bob Member" }),
    );
    let dialog = screen.getByRole("dialog", { name: "Remove access?" });
    expect(dialog.textContent).toContain("Bob Member");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(runtime.calls.some((c) => c.rpc === "RemoveAccess")).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Remove Bob Member" }));
    dialog = screen.getByRole("dialog", { name: "Remove access?" });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Remove access" }),
    );
    await waitFor(() => expect(screen.queryByText("Bob Member")).toBeNull());
    expect(runtime.calls.find((c) => c.rpc === "RemoveAccess")!.body).toEqual({
      id: "acc2",
    });
  });

  it("explains the last-owner rule when removing the last owner", async () => {
    renderAdmin(
      world({
        routes: {
          RemoveAccess: () => {
            throw new RpcFailure(
              "failed_precondition",
              "a partition must keep at least one owner",
            );
          },
        },
      }),
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Remove Ann Owner" }),
    );
    const dialog = screen.getByRole("dialog");
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Remove access" }),
    );
    expect((await within(dialog).findByRole("alert")).textContent).toBe(
      "A partition must keep at least one owner.",
    );
  });

  describe("fresh login for owner changes", () => {
    const STALE = () => Math.floor(Date.now() / 1000) - 600;
    const gateIn = (scope: HTMLElement) =>
      within(scope).findByRole("group", { name: "Sign in again to continue" });

    async function openRoles(runtime: ReturnType<typeof world>, name: string) {
      renderAdmin(runtime);
      fireEvent.click(
        await screen.findByRole("button", { name: `Change roles for ${name}` }),
      );
      return screen.getByRole("dialog");
    }

    it("asks before the form once Owner is ticked, then keeps the choice", async () => {
      const runtime = world({ roles: ["owner"], authTime: STALE() });
      const dialog = await openRoles(runtime, "Bob Member");
      fireEvent.click(within(dialog).getByRole("checkbox", { name: /^Owner/ }));
      const gate = await gateIn(dialog);
      expect(gate.hasAttribute("data-no-escape")).toBe(false);
      expect(within(dialog).queryByRole("checkbox")).toBeNull();
      expect(
        within(dialog).queryByRole("button", { name: "Save roles" }),
      ).toBeNull();

      fireEvent.click(
        within(gate).getByRole("button", { name: "Sign in again" }),
      );
      const owner = (await within(dialog).findByRole("checkbox", {
        name: /^Owner/,
      })) as HTMLInputElement;
      expect(owner.checked).toBe(true);
      expect(runtime.reauthenticate).toHaveBeenCalledWith({ maxAge: 300 });

      fireEvent.click(
        within(dialog).getByRole("button", { name: "Save roles" }),
      );
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(runtime.reauthenticate).toHaveBeenCalledTimes(1);
      expect(
        runtime.calls.find((c) => c.rpc === "SetAccessRoles")!.body,
      ).toEqual({ accessId: "acc2", roles: ["owner", "member"] });
    });

    it("cancelling the prompt undoes the Owner change and keeps the dialog", async () => {
      const runtime = world({ roles: ["owner"], authTime: STALE() });
      const dialog = await openRoles(runtime, "Ann Owner");
      fireEvent.click(within(dialog).getByRole("checkbox", { name: /^Owner/ }));
      const gate = await gateIn(dialog);
      fireEvent.click(within(gate).getByRole("button", { name: "Cancel" }));
      const owner = (await within(dialog).findByRole("checkbox", {
        name: /^Owner/,
      })) as HTMLInputElement;
      expect(owner.checked).toBe(true);
      expect(screen.getByRole("dialog")).toBe(dialog);
      expect(runtime.reauthenticate).not.toHaveBeenCalled();
    });

    it("Escape cancels only the prompt", async () => {
      const runtime = world({ roles: ["owner"], authTime: STALE() });
      const dialog = await openRoles(runtime, "Bob Member");
      fireEvent.click(within(dialog).getByRole("checkbox", { name: /^Owner/ }));
      fireEvent.keyDown(await gateIn(dialog), { key: "Escape" });
      expect(
        await within(dialog).findByRole("checkbox", { name: /^Owner/ }),
      ).toBeTruthy();
      expect(screen.getByRole("dialog")).toBe(dialog);
    });

    it("does not ask for a change that leaves Owner alone", async () => {
      const runtime = world({ authTime: STALE() });
      const dialog = await openRoles(runtime, "Bob Member");
      fireEvent.click(
        within(dialog).getByRole("checkbox", { name: /^Moderator/ }),
      );
      expect(
        within(dialog).queryByRole("group", { name: /Sign in/ }),
      ).toBeNull();
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Save roles" }),
      );
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(runtime.reauthenticate).not.toHaveBeenCalled();
    });

    it("still asks at submit when the login went stale after the form showed", async () => {
      const runtime = world({ roles: ["owner"] });
      const dialog = await openRoles(runtime, "Bob Member");
      fireEvent.click(within(dialog).getByRole("checkbox", { name: /^Owner/ }));
      await waitFor(() => expect(runtime.getLoginAge).toHaveBeenCalled());
      expect(
        within(dialog).queryByRole("group", { name: /Sign in/ }),
      ).toBeNull();
      vi.mocked(runtime.getLoginAge).mockReturnValue(600);
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Save roles" }),
      );
      const prompt = await within(dialog).findByRole("group", {
        name: "Sign in again to change owner access",
      });
      fireEvent.click(
        within(prompt).getByRole("button", { name: "Sign in again" }),
      );
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(
        runtime.calls.filter((c) => c.rpc === "SetAccessRoles"),
      ).toHaveLength(1);
    });

    it("asks once Owner is ticked in an invite, keeping the typed contact", async () => {
      const runtime = world({ roles: ["owner"], authTime: STALE() });
      renderAdmin(runtime);
      fireEvent.click(
        await screen.findByRole("button", { name: "Invite someone" }),
      );
      const dialog = screen.getByRole("dialog");
      fireEvent.change(within(dialog).getByLabelText("Email or phone number"), {
        target: { value: "cara@acme.co" },
      });
      fireEvent.click(within(dialog).getByRole("checkbox", { name: /^Owner/ }));
      const gate = await gateIn(dialog);
      expect(
        within(dialog).queryByRole("textbox", {
          name: "Email or phone number",
        }),
      ).toBeNull();
      fireEvent.click(
        within(gate).getByRole("button", { name: "Sign in again" }),
      );
      const contact = (await within(dialog).findByLabelText(
        "Email or phone number",
      )) as HTMLInputElement;
      expect(contact.value).toBe("cara@acme.co");
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Send invite" }),
      );
      await waitFor(() =>
        expect(runtime.calls.some((c) => c.rpc === "InviteMember")).toBe(true),
      );
      expect(runtime.reauthenticate).toHaveBeenCalledTimes(1);
    });

    it("asks when opening removal of an owner, and Cancel closes it", async () => {
      const runtime = world({ roles: ["owner"], authTime: STALE() });
      renderAdmin(runtime);
      fireEvent.click(
        await screen.findByRole("button", { name: "Remove Ann Owner" }),
      );
      const dialog = screen.getByRole("dialog");
      const gate = await gateIn(dialog);
      expect(
        within(dialog).queryByRole("button", { name: "Remove access" }),
      ).toBeNull();
      fireEvent.click(within(gate).getByRole("button", { name: "Cancel" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(runtime.calls.some((c) => c.rpc === "RemoveAccess")).toBe(false);
    });

    it("does not ask when removing a member who is not an owner", async () => {
      const runtime = world({ roles: ["owner"], authTime: STALE() });
      renderAdmin(runtime);
      fireEvent.click(
        await screen.findByRole("button", { name: "Remove Bob Member" }),
      );
      fireEvent.click(
        within(screen.getByRole("dialog")).getByRole("button", {
          name: "Remove access",
        }),
      );
      await waitFor(() => expect(screen.queryByText("Bob Member")).toBeNull());
      expect(runtime.reauthenticate).not.toHaveBeenCalled();
    });
  });

  it("explains what each role can do", async () => {
    renderAdmin(world());
    await memberRow("Ann Owner");
    fireEvent.click(screen.getByText("What can each role do?"));
    const moderator = screen.getByRole("region", { name: "Moderator" });
    expect(within(moderator).getByText("Opportunities")).toBeTruthy();
    expect(within(moderator).getByText("Moderation manage")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Service" })).toBeNull();
  });

  it("keeps the row's id and chosen roles when the response omits access", async () => {
    const runtime = world({ routes: { SetAccessRoles: () => ({}) } });
    renderAdmin(runtime);
    fireEvent.click(
      await screen.findByRole("button", {
        name: "Change roles for Bob Member",
      }),
    );
    const dialog = screen.getByRole("dialog");
    fireEvent.click(
      within(dialog).getByRole("checkbox", { name: /^Moderator/ }),
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Save roles" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(
      within(await memberRow("Bob Member")).getByText("Moderator"),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Remove Bob Member" }));
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Remove access",
      }),
    );
    await waitFor(() => expect(screen.queryByText("Bob Member")).toBeNull());
    expect(runtime.calls.find((c) => c.rpc === "RemoveAccess")!.body).toEqual({
      id: "acc2",
    });
  });

  it("keeps table semantics explicit for the phone card layout", async () => {
    renderAdmin(world());
    const row = await memberRow("Ann Owner");
    expect(row.getAttribute("role")).toBe("row");
    expect(row.closest("table")!.getAttribute("role")).toBe("table");
    expect(row.querySelectorAll('[role="cell"]').length).toBe(3);
    expect(
      screen.getAllByRole("columnheader").map((h) => h.getAttribute("role")),
    ).toEqual(["columnheader", "columnheader", "columnheader"]);
  });
});
