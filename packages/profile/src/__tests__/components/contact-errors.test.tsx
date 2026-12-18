import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import type { ReactNode } from "react";
import { AuthError } from "@stawi/auth-runtime";
import { ContactMethodItem } from "../../components/ContactMethodItem.js";
import { ContactMethods } from "../../components/ContactMethods.js";
import { VerifyDialog } from "../../components/VerifyDialog.js";
import {
  ProfileContext,
  type ProfileContextValue,
} from "../../context/profile-context.js";
import { HooksContext } from "../../context/hooks-context.js";
import {
  WrongCodeError,
  contactErrorKey,
} from "../../services/contact-errors.js";

const forbidden = () =>
  new AuthError(
    "API_FORBIDDEN" as never,
    'API 403: {"code":"permission_denied","message":"contact_manage"}',
  );

function wrap(overrides: Partial<ProfileContextValue>, locale = "en") {
  const value = {
    state: {
      loading: false,
      error: null,
      profile: {
        id: "p1",
        name: "Jane",
        email: "jane@x.co",
        contacts: [
          {
            id: "c1",
            type: "email",
            value: "jane@x.co",
            verified: false,
            primary: false,
          },
        ],
      },
      pendingVerification: { contactId: "c1", verificationId: "v1" },
    },
    updateProfile: vi.fn(),
    uploadAvatar: vi.fn(),
    setLanguage: vi.fn(),
    setCountry: vi.fn(),
    addContact: vi.fn(),
    removeContact: vi.fn().mockResolvedValue(undefined),
    sendVerification: vi.fn().mockResolvedValue(undefined),
    verifyContact: vi.fn().mockResolvedValue(undefined),
    dismissVerification: vi.fn(),
    requestVerification: vi.fn(),
    ...overrides,
  } as unknown as ProfileContextValue;
  return ({ children }: { children: ReactNode }) => (
    <HooksContext.Provider value={{ gravatar: false, locale }}>
      <ProfileContext.Provider value={value}>
        {children}
      </ProfileContext.Provider>
    </HooksContext.Provider>
  );
}

describe("contactErrorKey", () => {
  it.each([
    [forbidden(), "contacts.error.notAvailable"],
    [new Error("API 403: forbidden"), "contacts.error.notAvailable"],
    [
      new AuthError("API_VALIDATION" as never, "API 400: x"),
      "contacts.error.invalid",
    ],
    [
      new AuthError("API_UNAUTHORIZED" as never, "API 401: x"),
      "contacts.error.signIn",
    ],
    [
      new AuthError("API_NOT_FOUND" as never, "API 404: x"),
      "contacts.error.notFound",
    ],
    [new WrongCodeError(), "verify.wrongCode"],
    [new Error("boom"), "contacts.error.failed"],
  ])("%s -> %s", (err, key) => {
    expect(contactErrorKey(err)).toBe(key);
  });
});

describe("contact errors read plainly", () => {
  it("a 403 on Verify says it is not available yet", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const Wrapper = wrap({
      sendVerification: vi.fn().mockRejectedValue(forbidden()),
    });
    render(
      <Wrapper>
        <ContactMethodItem
          contact={{
            id: "c1",
            type: "email",
            value: "jane@x.co",
            verified: false,
            primary: false,
          }}
          editing
        />
      </Wrapper>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Verify" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(
      /not available yet/i,
    );
  });

  it("a 403 when adding a contact says it is not available yet", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const Wrapper = wrap({
      addContact: vi.fn().mockRejectedValue(forbidden()),
    });
    render(
      <Wrapper>
        <ContactMethods />
      </Wrapper>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Edit contacts" }));
    fireEvent.click(screen.getByRole("button", { name: "+ Add Contact" }));
    fireEvent.change(
      screen.getByPlaceholderText("email@example.com or +254..."),
      {
        target: { value: "b@x.co" },
      },
    );
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(
      /not available yet/i,
    );
  });

  it("a wrong code says so in the dialog, in Swahili too", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const Wrapper = wrap(
      { verifyContact: vi.fn().mockRejectedValue(new WrongCodeError()) },
      "sw",
    );
    render(
      <Wrapper>
        <VerifyDialog />
      </Wrapper>,
    );
    fireEvent.change(screen.getByPlaceholderText("000000"), {
      target: { value: "111111" },
    });
    fireEvent.submit(screen.getByPlaceholderText("000000").closest("form")!);
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Msimbo huo haulingani. Uangalie kisha ujaribu tena.",
    );
  });
});
