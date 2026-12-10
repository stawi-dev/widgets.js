import type { AuthRuntime } from "@stawi/auth-runtime";
import { connectTransport } from "./connect.js";

const SERVICE = "tenancy.v1.TenancyService";

/** A person's access to a partition, with the roles it carries. */
export interface Access {
  id: string;
  profileId: string;
  partitionId?: string;
  state?: string;
  createdAt?: string;
  roles: string[];
}

export interface Partition {
  id: string;
  name?: string;
  parentId?: string;
  domain?: string;
}

export interface RoleBinding {
  permissions: string[];
}

export interface ServiceNamespace {
  namespace: string;
  permissions: string[];
  /** Role name → the permissions it carries in this namespace. */
  roleBindings: Record<string, RoleBinding>;
}

export interface InviteMemberInput {
  partitionId: string;
  /** Email address or E.164 phone number. */
  contact: string;
  roles: string[];
}

export interface InviteMemberResult {
  access: Access;
  /** No profile existed for the contact, so one was created. */
  profileCreated: boolean;
  /** False when the person already had access; their roles were replaced. */
  accessCreated: boolean;
}

export interface TenancyClient {
  listAccess(partitionId: string): Promise<Access[]>;
  inviteMember(input: InviteMemberInput): Promise<InviteMemberResult>;
  setAccessRoles(accessId: string, roles: string[]): Promise<Access>;
  removeAccess(accessId: string): Promise<void>;
  listServiceNamespaces(): Promise<ServiceNamespace[]>;
  listPartitions(query?: string): Promise<Partition[]>;
  getPartition(id: string): Promise<Partition>;
  /** Admin manifests (raw JSON) the caller may use on the partition. */
  listAdminManifests(partitionId: string): Promise<unknown[]>;
}

export interface TenancyClientDeps {
  runtime: Pick<AuthRuntime, "fetch">;
  /** Base URL of the tenancy service, e.g. `https://api.stawi.org/tenancy`. */
  apiBaseUrl: string;
}

type Wire = Record<string, unknown>;

function str(v: unknown): string | undefined {
  return typeof v === "string" && v.length > 0 ? v : undefined;
}

/** Connect JSON is camelCase, but snake_case is accepted too. */
function pick(o: Wire, camel: string, snake: string): unknown {
  return o[camel] ?? o[snake];
}

function toAccess(raw: unknown): Access {
  const o = (raw ?? {}) as Wire;
  const partition = (o.partition ?? {}) as Wire;
  const roles = Array.isArray(o.roles)
    ? o.roles.filter((r): r is string => typeof r === "string")
    : [];
  return {
    id: String(o.id ?? ""),
    profileId: String(pick(o, "profileId", "profile_id") ?? ""),
    partitionId: str(partition.id),
    state: str(o.state),
    createdAt: str(pick(o, "createdAt", "created_at")),
    roles,
  };
}

function toPartition(raw: unknown): Partition {
  const o = (raw ?? {}) as Wire;
  const out: Partition = { id: String(o.id ?? "") };
  const name = str(o.name);
  const parentId = str(pick(o, "parentId", "parent_id"));
  const domain = str(o.domain);
  if (name) out.name = name;
  if (parentId) out.parentId = parentId;
  if (domain) out.domain = domain;
  return out;
}

function toNamespace(raw: unknown): ServiceNamespace {
  const o = (raw ?? {}) as Wire;
  const bindings = (pick(o, "roleBindings", "role_bindings") ?? {}) as Record<
    string,
    { permissions?: unknown }
  >;
  const roleBindings: Record<string, RoleBinding> = {};
  for (const [role, b] of Object.entries(bindings)) {
    roleBindings[role] = {
      permissions: Array.isArray(b?.permissions)
        ? b.permissions.filter((p): p is string => typeof p === "string")
        : [],
    };
  }
  return {
    namespace: String(o.namespace ?? ""),
    permissions: Array.isArray(o.permissions)
      ? o.permissions.filter((p): p is string => typeof p === "string")
      : [],
    roleBindings,
  };
}

/** Connect JSON client for the tenancy calls the admin console makes. */
export function createTenancyClient(deps: TenancyClientDeps): TenancyClient {
  const rpc = connectTransport(deps.runtime, deps.apiBaseUrl, SERVICE);

  return {
    async listAccess(partitionId) {
      const rows = await rpc.stream<unknown>("ListAccess", { partitionId });
      return rows.map(toAccess);
    },
    async inviteMember(input) {
      const res = await rpc.unary<Wire>("InviteMember", {
        partitionId: input.partitionId,
        contact: input.contact,
        roles: input.roles,
      });
      return {
        access: toAccess(res.access),
        profileCreated: pick(res, "profileCreated", "profile_created") === true,
        accessCreated: pick(res, "accessCreated", "access_created") === true,
      };
    },
    async setAccessRoles(accessId, roles) {
      const res = await rpc.unary<Wire>("SetAccessRoles", { accessId, roles });
      return toAccess(res.access);
    },
    async removeAccess(accessId) {
      await rpc.unary("RemoveAccess", { id: accessId });
    },
    async listServiceNamespaces() {
      const res = await rpc.unary<{ data?: unknown[] }>(
        "ListServiceNamespaces",
        {},
      );
      return (res.data ?? []).map(toNamespace);
    },
    async listPartitions(query) {
      const rows = await rpc.stream<unknown>(
        "ListPartition",
        query ? { query } : {},
      );
      return rows.map(toPartition);
    },
    async listAdminManifests(partitionId) {
      const res = await rpc.unary<{ manifests?: unknown[] }>(
        "ListAdminManifests",
        { partitionId },
      );
      return Array.isArray(res.manifests) ? res.manifests : [];
    },
    async getPartition(id) {
      const res = await rpc.unary<{ data?: unknown }>("GetPartition", { id });
      return toPartition(res.data ?? { id });
    },
  };
}
