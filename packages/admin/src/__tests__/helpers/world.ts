import { RpcFailure, fakeRuntime, type FakeRuntime } from "./fake-runtime.js";
import type { FakeRuntimeOptions } from "./fake-runtime.js";

export const NAMESPACES = [
  {
    namespace: "service_opportunities",
    permissions: ["crawl_operate", "moderation_manage"],
    roleBindings: {
      owner: { permissions: ["crawl_operate", "moderation_manage"] },
      admin: { permissions: ["crawl_operate"] },
      moderator: { permissions: ["moderation_manage"] },
      service: { permissions: ["crawl_operate"] },
    },
  },
];

export interface Member {
  id: string;
  profileId: string;
  roles: string[];
  name?: string;
  email?: string;
}

export const DEFAULT_MEMBERS: Member[] = [
  {
    id: "acc1",
    profileId: "p1",
    roles: ["owner"],
    name: "Ann Owner",
    email: "ann@acme.co",
  },
  {
    id: "acc2",
    profileId: "p2",
    roles: ["member"],
    name: "Bob Member",
    email: "bob@acme.co",
  },
];

export interface WorldOptions extends FakeRuntimeOptions {
  members?: Member[];
  partitions?: { id: string; name: string }[];
}

/**
 * A small in-memory tenancy + profile backend behind the fake runtime:
 * members can be listed, invited, re-roled and removed, and the list RPC
 * reflects every change.
 */
export function world(
  opts: WorldOptions = {},
): FakeRuntime & { members: Member[] } {
  const members = (opts.members ?? DEFAULT_MEMBERS).map((m) => ({ ...m }));
  const partitions = opts.partitions ?? [
    { id: "acme", name: "Acme Farms" },
    { id: "beta", name: "Beta Foods" },
  ];
  let seq = 100;
  const wire = (m: Member) => ({
    id: m.id,
    profileId: m.profileId,
    state: "ACTIVE",
    roles: m.roles,
  });
  const runtime = fakeRuntime({
    roles: opts.roles ?? ["admin"],
    claims: opts.claims ?? { sub: "p1", partition_id: "acme" },
    state: opts.state,
    // A login from just now unless a test says otherwise.
    authTime:
      "authTime" in opts ? opts.authTime : Math.floor(Date.now() / 1000),
    routes: {
      ListAccess: () => [{ data: members.map(wire) }],
      ListServiceNamespaces: () => ({ data: NAMESPACES }),
      ListPartition: () => [{ data: partitions }],
      GetPartition: (b) => ({
        data: partitions.find((p) => p.id === b.id) ?? { id: b.id },
      }),
      GetById: (b) => {
        const m = members.find((x) => x.profileId === b.id);
        if (!m) throw new RpcFailure("not_found", "no profile", 404);
        return {
          data: {
            id: m.profileId,
            properties: m.name ? { au_name: m.name } : {},
            contacts: m.email ? [{ type: "EMAIL", detail: m.email }] : [],
          },
        };
      },
      InviteMember: (b) => {
        const m: Member = {
          id: `acc${++seq}`,
          profileId: `p${seq}`,
          roles: b.roles,
          email: b.contact,
        };
        members.push(m);
        return { access: wire(m), profileCreated: true, accessCreated: true };
      },
      SetAccessRoles: (b) => {
        const m = members.find((x) => x.id === b.accessId)!;
        m.roles = b.roles;
        return { access: wire(m) };
      },
      RemoveAccess: (b) => {
        const i = members.findIndex((x) => x.id === b.id);
        members.splice(i, 1);
        return { succeeded: true };
      },
      ...(opts.routes ?? {}),
    },
  });
  return Object.assign(runtime, { members });
}
