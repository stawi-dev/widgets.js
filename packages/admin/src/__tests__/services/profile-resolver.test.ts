import { describe, it, expect } from "vitest";
import { createProfileResolver } from "../../services/profile-resolver.js";
import { fakeRuntime, RpcFailure } from "../helpers/fake-runtime.js";

const BASE = "https://api.stawi.org/profile";

function profile(id: string, name: string, email: string) {
  return {
    data: {
      id,
      properties: { au_name: name },
      contacts: [{ type: "EMAIL", detail: email }],
    },
  };
}

describe("profile resolver", () => {
  it("resolves names and primary contacts, caching hits", async () => {
    const runtime = fakeRuntime({
      routes: { GetById: (b) => profile(b.id, `Name ${b.id}`, `${b.id}@x.io`) },
    });
    const resolver = createProfileResolver({
      runtime,
      profileApiBaseUrl: BASE,
    });
    const first = await resolver.resolve(["p1", "p2", "p1"]);
    expect(first.get("p1")).toEqual({
      id: "p1",
      name: "Name p1",
      email: "p1@x.io",
    });
    expect(runtime.calls).toHaveLength(2);
    await resolver.resolve(["p1"]);
    expect(runtime.calls).toHaveLength(2);
  });

  it("reads a phone number when there is no email", async () => {
    const runtime = fakeRuntime({
      routes: {
        GetById: () => ({
          data: {
            id: "p1",
            contacts: [{ type: "MSISDN", detail: "+254700000001" }],
          },
        }),
      },
    });
    const resolver = createProfileResolver({
      runtime,
      profileApiBaseUrl: BASE,
    });
    expect((await resolver.resolve(["p1"])).get("p1")).toEqual({
      id: "p1",
      phone: "+254700000001",
    });
  });

  it("stops asking after a permission failure and skips unreadable ids", async () => {
    let n = 0;
    const runtime = fakeRuntime({
      routes: {
        GetById: () => {
          n++;
          throw new RpcFailure("permission_denied", "no", 403);
        },
      },
    });
    const resolver = createProfileResolver({
      runtime,
      profileApiBaseUrl: BASE,
    });
    expect((await resolver.resolve(["p1"])).size).toBe(0);
    await resolver.resolve(["p2"]);
    expect(n).toBe(1);
  });
});
