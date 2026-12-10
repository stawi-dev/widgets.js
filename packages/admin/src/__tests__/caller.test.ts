import { describe, it, expect } from "vitest";
import { readCaller } from "../caller.js";
import { fakeRuntime } from "./helpers/fake-runtime.js";

describe("readCaller", () => {
  it("treats a token with the internal role as a platform operator", async () => {
    const runtime = fakeRuntime({
      roles: ["internal", "owner"],
      claims: { sub: "p1", partition_id: "root" },
    });
    expect(await readCaller(runtime)).toEqual({
      profileId: "p1",
      partitionId: "root",
      roles: ["internal", "owner"],
      isOperator: true,
    });
  });

  it("pins everyone else to the token's partition", async () => {
    const runtime = fakeRuntime({
      roles: ["admin"],
      claims: { sub: "p2", partition_id: "acme" },
    });
    const caller = await readCaller(runtime);
    expect(caller.isOperator).toBe(false);
    expect(caller.partitionId).toBe("acme");
  });

  it("prefers an explicit profile_id claim over sub", async () => {
    const runtime = fakeRuntime({
      claims: { sub: "subject", profile_id: "p3", partition_id: "x" },
    });
    expect((await readCaller(runtime)).profileId).toBe("p3");
  });
});
