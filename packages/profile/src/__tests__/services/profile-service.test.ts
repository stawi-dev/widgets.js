import { describe, it, expect, vi } from "vitest";
import {
  getProfile,
  updateProfile,
  addContact,
  removeContact,
  createContactVerification,
  checkVerification,
  newVerificationId,
} from "../../services/profile-service.js";

/**
 * profile.v1 request messages as deployed (service-profile
 * proto/profile/profile/v1/profile.proto at v1.58.9; the same fields as
 * the BSR module the service is built from, commit 37a702425cb2). Connect
 * JSON accepts a field's proto name or its lowerCamelCase JSON name;
 * anything else is rejected as an unknown field. `required` are the fields
 * whose buf.validate rule has no IGNORE_IF_ZERO_VALUE.
 */
const ID = /^[0-9a-z_-]{3,40}$/;
const PROTO: Record<string, { fields: string[]; required: string[] }> = {
  GetById: { fields: ["id"], required: [] },
  Update: { fields: ["id", "properties", "state", "scoped"], required: [] },
  AddContact: { fields: ["id", "contact", "extras"], required: [] },
  CreateContactVerification: {
    fields: [
      "id",
      "contact_id",
      "contactId",
      "code",
      "duration_to_expire",
      "durationToExpire",
    ],
    required: ["id", "contactId"],
  },
  CheckVerification: { fields: ["id", "code"], required: ["id"] },
  RemoveContact: { fields: ["id"], required: ["id"] },
};

/** Problems with `body` as a `method` request; empty when it matches the proto. */
function contractProblems(method: string, body: Record<string, unknown>) {
  const spec = PROTO[method]!;
  const problems: string[] = [];
  for (const key of Object.keys(body)) {
    if (!spec.fields.includes(key)) problems.push(`unknown field ${key}`);
  }
  for (const key of spec.required) {
    const snake = key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
    const value = body[key] ?? body[snake];
    if (typeof value !== "string" || !ID.test(value))
      problems.push(`${key} missing or not an id`);
  }
  return problems;
}

function runtimeWith(response: unknown) {
  return { fetch: vi.fn().mockResolvedValue(response) } as any;
}

function sent(rt: any) {
  const [url, init] = rt.fetch.mock.calls[0];
  const method = String(url).split("/").pop()!;
  return { url, init, method, body: JSON.parse(init.body) };
}

describe("profile-service requests match the deployed profile.v1 proto", () => {
  it("GetById sends { id } as a read (no Idempotency-Key)", async () => {
    const rt = runtimeWith({ data: { id: "p1" } });
    await getProfile(rt, "p1");
    const { url, init, method, body } = sent(rt);
    expect(url).toBe("/profile/profile.v1.ProfileService/GetById");
    expect(body).toEqual({ id: "p1" });
    expect(init.headers["Idempotency-Key"]).toBeUndefined();
    expect(contractProblems(method, body)).toEqual([]);
  });

  it("Update sends { id, properties }", async () => {
    const rt = runtimeWith({ data: { id: "p1" } });
    await updateProfile(rt, "p1", { au_name: "Alice" });
    const { url, init, method, body } = sent(rt);
    expect(url).toBe("/profile/profile.v1.ProfileService/Update");
    expect(body).toEqual({ id: "p1", properties: { au_name: "Alice" } });
    expect(init.headers["Idempotency-Key"]).toEqual(expect.any(String));
    expect(contractProblems(method, body)).toEqual([]);
  });

  it("AddContact sends { id: profile, contact: detail }", async () => {
    const rt = runtimeWith({ data: { id: "p1" }, verificationId: "v1" });
    await addContact(rt, "p1", "a@b.co");
    const { url, method, body } = sent(rt);
    expect(url).toBe("/profile/profile.v1.ProfileService/AddContact");
    expect(body).toEqual({ id: "p1", contact: "a@b.co" });
    expect(contractProblems(method, body)).toEqual([]);
  });

  it("CreateContactVerification sends a new verification id and the contact", async () => {
    const rt = runtimeWith({ id: "x", success: true });
    await createContactVerification(rt, "contact_1");
    const { url, method, body } = sent(rt);
    expect(url).toBe(
      "/profile/profile.v1.ProfileService/CreateContactVerification",
    );
    expect(body).toEqual({
      id: expect.stringMatching(ID),
      contactId: "contact_1",
    });
    expect(contractProblems(method, body)).toEqual([]);
  });

  it("CreateContactVerification uses a given verification id", async () => {
    const rt = runtimeWith({ id: "ver_1", success: true });
    await createContactVerification(rt, "contact_1", "ver_1");
    expect(sent(rt).body).toEqual({ id: "ver_1", contactId: "contact_1" });
  });

  it("CheckVerification sends { id: verification, code }", async () => {
    const rt = runtimeWith({ id: "ver_1", success: true });
    await checkVerification(rt, "ver_1", "123456");
    const { url, method, body } = sent(rt);
    expect(url).toBe("/profile/profile.v1.ProfileService/CheckVerification");
    expect(body).toEqual({ id: "ver_1", code: "123456" });
    expect(contractProblems(method, body)).toEqual([]);
  });

  it("RemoveContact sends { id: contact }", async () => {
    const rt = runtimeWith(undefined);
    await removeContact(rt, "contact_1");
    const { url, method, body } = sent(rt);
    expect(url).toBe("/profile/profile.v1.ProfileService/RemoveContact");
    expect(body).toEqual({ id: "contact_1" });
    expect(contractProblems(method, body)).toEqual([]);
  });

  it("new verification ids fit the proto's id rule and differ", () => {
    const a = newVerificationId();
    expect(a).toMatch(ID);
    expect(newVerificationId()).not.toBe(a);
  });
});

describe("the contract check rejects the shapes the widget used to send", () => {
  it.each([
    ["AddContact", { profile_id: "p1", type: 0, detail: "a@b.co" }],
    ["RemoveContact", { contact_id: "contact_1" }],
    ["CheckVerification", { verification_id: "ver_1", code: "123456" }],
    ["CreateContactVerification", { contact_id: "contact_1" }],
  ])("%s %j", (method, body) => {
    expect(contractProblems(method, body)).not.toEqual([]);
  });
});
