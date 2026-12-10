import { describe, it, expect, vi } from "vitest";
import {
  act,
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react";
import { ProfilePopover } from "../../components/ProfilePopover.js";
import {
  ProfileContext,
  type ProfileContextValue,
} from "../../context/profile-context.js";
import {
  AuthContext,
  type AuthContextValue,
} from "../../context/auth-context.js";
import { HooksContext } from "../../context/hooks-context.js";

function setup({
  roles,
  adminPanel,
  adminPanelUrl,
  locale = "en",
}: {
  roles: string[];
  adminPanel?: () => void;
  adminPanelUrl?: string;
  locale?: string;
}) {
  const auth: AuthContextValue = {
    authState: "authenticated",
    runtime: {
      getRoles: vi.fn().mockResolvedValue(roles),
    } as unknown as AuthContextValue["runtime"],
    ensureAuthenticated: vi.fn(),
    logout: vi.fn(),
  };
  const profile = {
    state: {
      loading: false,
      error: null,
      profile: { id: "1", name: "Jane Doe", email: "j@x.co", contacts: [] },
      pendingVerification: null,
    },
    updateProfile: vi.fn(),
    uploadAvatar: vi.fn(),
    setLanguage: vi.fn(),
    setCountry: vi.fn(),
    addContact: vi.fn(),
    removeContact: vi.fn(),
    sendVerification: vi.fn(),
    verifyContact: vi.fn(),
    dismissVerification: vi.fn(),
  } as unknown as ProfileContextValue;
  render(
    <HooksContext.Provider value={{ gravatar: false, locale }}>
      <AuthContext.Provider value={auth}>
        <ProfileContext.Provider value={profile}>
          <ProfilePopover
            adminPanel={adminPanel}
            adminPanelUrl={adminPanelUrl}
          />
        </ProfileContext.Provider>
      </AuthContext.Provider>
    </HooksContext.Provider>,
  );
  const trigger = screen.getByLabelText("Open profile menu");
  fireEvent.click(trigger);
  return { trigger, auth };
}

describe("Admin settings menu item", () => {
  it.each([["owner"], ["admin"], ["internal"]])(
    "is shown to %s and opens the host's panel after closing the menu",
    async (role) => {
      const adminPanel = vi.fn();
      const { trigger } = setup({ roles: [role], adminPanel });
      const item = await screen.findByRole("button", {
        name: "Admin settings",
      });
      fireEvent.click(item);
      expect(trigger.getAttribute("aria-expanded")).toBe("false");
      await waitFor(() => expect(adminPanel).toHaveBeenCalledTimes(1));
      expect(document.activeElement).toBe(trigger);
    },
  );

  it("is hidden from members and moderators", async () => {
    const { auth } = setup({
      roles: ["member", "moderator"],
      adminPanel: vi.fn(),
    });
    await waitFor(() => expect(auth.runtime.getRoles).toHaveBeenCalled());
    await act(async () => {});
    expect(screen.queryByRole("button", { name: "Admin settings" })).toBeNull();
  });

  it("is not shown without an adminPanel callback", async () => {
    setup({ roles: ["owner"] });
    await act(async () => {});
    expect(screen.queryByRole("button", { name: "Admin settings" })).toBeNull();
  });

  it("replaces the external admin link when both are given", async () => {
    setup({
      roles: ["admin"],
      adminPanel: vi.fn(),
      adminPanelUrl: "https://admin.example.com",
    });
    expect(
      await screen.findByRole("button", { name: "Admin settings" }),
    ).toBeTruthy();
    expect(screen.queryByText("Admin Panel")).toBeNull();
  });

  it("shows platform operators the external admin link", async () => {
    setup({ roles: ["internal"], adminPanelUrl: "https://admin.example.com" });
    const link = (await screen.findByText("Admin Panel")).closest("a")!;
    expect(link.getAttribute("href")).toBe("https://admin.example.com");
    expect(screen.queryByRole("button", { name: "Admin settings" })).toBeNull();
  });

  it("speaks Swahili", async () => {
    setup({ roles: ["owner"], adminPanel: vi.fn(), locale: "sw" });
    expect(
      await screen.findByRole("button", { name: "Mipangilio ya msimamizi" }),
    ).toBeTruthy();
  });
});
