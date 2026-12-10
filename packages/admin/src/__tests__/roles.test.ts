import { describe, it, expect } from "vitest";
import { describeRole, humanise, roleCatalog, serviceLabel } from "../roles.js";
import type { ServiceNamespace } from "../services/tenancy-client.js";

const NAMESPACES: ServiceNamespace[] = [
  {
    namespace: "service_opportunities",
    permissions: ["crawl_operate", "moderation_manage"],
    roleBindings: {
      owner: { permissions: ["crawl_operate", "moderation_manage"] },
      moderator: { permissions: ["moderation_manage"] },
      service: { permissions: ["crawl_operate"] },
    },
  },
  {
    namespace: "service_checkout",
    permissions: ["checkout_methods_manage"],
    roleBindings: {
      admin: { permissions: ["checkout_methods_manage"] },
      auditor: { permissions: [] },
    },
  },
];

describe("roles", () => {
  it("offers owner, admin, member, then every bound role except service", () => {
    expect(roleCatalog(NAMESPACES)).toEqual([
      "owner",
      "admin",
      "member",
      "auditor",
      "moderator",
    ]);
  });

  it("offers the standard roles even with an empty catalogue", () => {
    expect(roleCatalog([])).toEqual(["owner", "admin", "member"]);
  });

  it("humanises identifiers", () => {
    expect(humanise("crawl_operate")).toBe("Crawl operate");
    expect(serviceLabel("service_opportunities")).toBe("Opportunities");
    expect(serviceLabel("tenancy")).toBe("Tenancy");
  });

  it("describes what a role grants, grouped by service", () => {
    expect(describeRole("owner", NAMESPACES)).toEqual([
      {
        service: "Opportunities",
        permissions: ["Crawl operate", "Moderation manage"],
      },
    ]);
    expect(describeRole("auditor", NAMESPACES)).toEqual([]);
  });
});
