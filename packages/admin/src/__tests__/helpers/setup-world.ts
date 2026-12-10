import { RpcFailure, type RpcHandler } from "./fake-runtime.js";
import { world, type WorldOptions } from "./world.js";
import tenancyManifest from "../fixtures/tenancy-manifest.json";

export const OPPORTUNITIES_MANIFEST = {
  schemaVersion: 1,
  service: "service_opportunities",
  audiencePath: "/opportunities",
  wizards: [
    {
      id: "alerts",
      title: "Job alerts",
      scope: "PARTITION",
      check: {
        procedure: "/opportunities.v1.OpportunitiesService/CheckAlerts",
      },
      steps: [],
    },
  ],
};

export const CHECKOUT_MANIFEST = {
  schemaVersion: 1,
  service: "service_checkout",
  audiencePath: "/checkout",
  wizards: [
    {
      id: "methods",
      title: "Payment methods",
      scope: "PARTITION",
      check: { procedure: "/checkout.v1.CheckoutService/CheckMethods" },
      steps: [],
    },
    {
      id: "platform-account",
      title: "Platform account",
      scope: "PLATFORM",
      check: { procedure: "/checkout.v1.CheckoutService/CheckPlatformAccount" },
      steps: [],
    },
  ],
};

export interface StoredPartition {
  id: string;
  name: string;
  description: string;
  version: number;
  properties: Record<string, unknown>;
}

export interface SetupWorldOptions extends WorldOptions {
  manifests?: unknown[];
  partition?: Partial<StoredPartition>;
}

/** `world()` plus a partition store and the admin manifest RPCs. */
export function setupWorld(opts: SetupWorldOptions = {}) {
  const partition: StoredPartition = {
    id: "acme",
    name: "Acme Farms",
    description: "Fresh produce from Nakuru",
    version: 3,
    properties: { branding_name: "Acme", currencies: ["KES"], legacy: "keep" },
    ...opts.partition,
  };
  const routes: Record<string, RpcHandler> = {
    ListAdminManifests: () => ({
      manifests: opts.manifests ?? [tenancyManifest],
    }),
    CheckPartitionSetup: () => ({
      result: partition.properties.branding_primary_colour
        ? { state: "COMPLETE" }
        : { state: "INCOMPLETE", message: "Add a primary colour" },
    }),
    CheckAlerts: () => ({ result: { state: "COMPLETE" } }),
    CheckMethods: () => {
      throw new RpcFailure("unavailable", "down", 503);
    },
    CheckPlatformAccount: () => ({ state: "INCOMPLETE" }),
    GetPartition: () => ({
      data: {
        ...partition,
        tenantId: "t1",
        state: "ACTIVE",
        createdAt: "2026-01-01T00:00:00Z",
        properties: { ...partition.properties },
      },
    }),
    UpdatePartition: (b) => {
      if (b.version && b.version !== partition.version) {
        throw new RpcFailure("aborted", "partition changed", 409);
      }
      if (b.name) partition.name = b.name;
      if (b.description) partition.description = b.description;
      for (const [k, v] of Object.entries(
        (b.properties ?? {}) as Record<string, unknown>,
      )) {
        if (v === null) delete partition.properties[k];
        else partition.properties[k] = v;
      }
      partition.version++;
      return { data: { ...partition } };
    },
    ...(opts.routes ?? {}),
  };
  const runtime = world({ ...opts, routes });
  return Object.assign(runtime, { partition });
}
