import { describe, it, expect } from "vitest";
import { createTenancyClient } from "../../services/tenancy-client.js";
import { AdminError } from "../../services/errors.js";
import { fakeRuntime, RpcFailure } from "../helpers/fake-runtime.js";

const BASE = "https://api.stawi.org/tenancy";

describe("tenancy client", () => {
  it("lists a partition's accesses over a server stream, normalising fields", async () => {
    const runtime = fakeRuntime({
      routes: {
        ListAccess: () => [
          {
            data: [
              {
                id: "acc1",
                profileId: "p1",
                partition: { id: "part1", name: "Acme" },
                state: "ACTIVE",
                createdAt: "2026-12-01T00:00:00Z",
                roles: ["owner", "admin"],
              },
            ],
          },
          { data: [{ id: "acc2", profile_id: "p2", state: "ACTIVE" }] },
        ],
      },
    });
    const client = createTenancyClient({ runtime, apiBaseUrl: BASE + "/" });
    const out = await client.listAccess("part1");

    expect(runtime.calls[0]!.url).toBe(
      `${BASE}/tenancy.v1.TenancyService/ListAccess`,
    );
    expect(runtime.calls[0]!.body).toEqual({ partitionId: "part1" });
    expect(out).toEqual([
      {
        id: "acc1",
        profileId: "p1",
        partitionId: "part1",
        state: "ACTIVE",
        createdAt: "2026-12-01T00:00:00Z",
        roles: ["owner", "admin"],
      },
      {
        id: "acc2",
        profileId: "p2",
        partitionId: undefined,
        state: "ACTIVE",
        createdAt: undefined,
        roles: [],
      },
    ]);
  });

  it("invites a member and reports what the server created", async () => {
    const runtime = fakeRuntime({
      routes: {
        InviteMember: () => ({
          access: { id: "acc9", profileId: "p9", roles: ["admin"] },
          profileCreated: true,
          accessCreated: true,
        }),
      },
    });
    const client = createTenancyClient({ runtime, apiBaseUrl: BASE });
    const res = await client.inviteMember({
      partitionId: "part1",
      contact: "ann@example.com",
      roles: ["admin"],
    });
    expect(runtime.calls[0]!.body).toEqual({
      partitionId: "part1",
      contact: "ann@example.com",
      roles: ["admin"],
    });
    expect(res.access.id).toBe("acc9");
    expect(res.access.roles).toEqual(["admin"]);
    expect(res.profileCreated).toBe(true);
    expect(res.accessCreated).toBe(true);
  });

  it("replaces an access's roles", async () => {
    const runtime = fakeRuntime({
      routes: {
        SetAccessRoles: (b) => ({ access: { id: b.accessId, roles: b.roles } }),
      },
    });
    const client = createTenancyClient({ runtime, apiBaseUrl: BASE });
    const access = await client.setAccessRoles("acc1", ["member"]);
    expect(runtime.calls[0]!.body).toEqual({
      accessId: "acc1",
      roles: ["member"],
    });
    expect(access.roles).toEqual(["member"]);
  });

  it("removes an access by id", async () => {
    const runtime = fakeRuntime({
      routes: { RemoveAccess: () => ({ succeeded: true }) },
    });
    const client = createTenancyClient({ runtime, apiBaseUrl: BASE });
    await client.removeAccess("acc1");
    expect(runtime.calls[0]!.body).toEqual({ id: "acc1" });
  });

  it("reads the role catalogue from ListServiceNamespaces", async () => {
    const runtime = fakeRuntime({
      routes: {
        ListServiceNamespaces: () => ({
          data: [
            {
              namespace: "service_opportunities",
              permissions: ["crawl_operate"],
              roleBindings: { moderator: { permissions: ["crawl_operate"] } },
            },
          ],
        }),
      },
    });
    const client = createTenancyClient({ runtime, apiBaseUrl: BASE });
    const ns = await client.listServiceNamespaces();
    expect(ns[0]!.roleBindings.moderator!.permissions).toEqual([
      "crawl_operate",
    ]);
  });

  it("lists partitions and gets one by id", async () => {
    const runtime = fakeRuntime({
      routes: {
        ListPartition: () => [{ data: [{ id: "a", name: "Alpha" }] }],
        GetPartition: (b) => ({ data: { id: b.id, name: "Beta" } }),
      },
    });
    const client = createTenancyClient({ runtime, apiBaseUrl: BASE });
    expect(await client.listPartitions()).toEqual([{ id: "a", name: "Alpha" }]);
    expect(await client.getPartition("b")).toEqual({ id: "b", name: "Beta" });
  });

  it("surfaces the server's Connect error code", async () => {
    const runtime = fakeRuntime({
      routes: {
        RemoveAccess: () => {
          throw new RpcFailure(
            "failed_precondition",
            "partition must keep at least one owner",
          );
        },
      },
    });
    const client = createTenancyClient({ runtime, apiBaseUrl: BASE });
    const err = await client.removeAccess("acc1").catch((e) => e);
    expect(err).toBeInstanceOf(AdminError);
    expect(err.code).toBe("failed_precondition");
  });
});
