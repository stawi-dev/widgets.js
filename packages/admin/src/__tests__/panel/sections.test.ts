import { describe, it, expect } from "vitest";
import { sectionOf } from "../../panel/sections.js";
import type { AdminManifest, AdminWizard } from "../../manifest.js";

const manifest = (service: string): AdminManifest => ({
  schemaVersion: 1,
  service,
  audiencePath: "/x",
});
const wizard = (section?: string): AdminWizard => ({
  id: "w",
  title: "W",
  scope: "PARTITION",
  section,
});

describe("sectionOf", () => {
  it.each([
    ["general", "general"],
    ["members", "members"],
    ["authentication", "authentication"],
    ["payments", "payments"],
    ["notifications", "notifications"],
    ["other", "other"],
    ["Payments", "payments"],
    [" NOTIFICATIONS ", "notifications"],
  ])("uses the wizard's own section %j", (section, want) => {
    // service_checkout maps to payments, so the field must win over it.
    expect(sectionOf(manifest("service_checkout"), wizard(section))).toBe(want);
    expect(sectionOf(manifest("service_opportunities"), wizard(section))).toBe(
      want,
    );
  });

  it.each([
    ["service_tenancy", "general"],
    ["service_payment", "payments"],
    ["service_payments", "payments"],
    ["service_checkout", "payments"],
    ["service_notification", "notifications"],
    ["service_authentication", "authentication"],
    ["checkout", "payments"],
  ])("falls back to the service map for %s", (service, want) => {
    expect(sectionOf(manifest(service), wizard())).toBe(want);
  });

  it("falls back to the service when the section is unknown or blank", () => {
    expect(sectionOf(manifest("service_checkout"), wizard("billing"))).toBe(
      "payments",
    );
    expect(sectionOf(manifest("service_checkout"), wizard(""))).toBe(
      "payments",
    );
  });

  it.each(["service_opportunities", "service_constructor", "constructor", ""])(
    "sends an unknown service %j to Other settings",
    (service) => {
      expect(sectionOf(manifest(service), wizard())).toBe("other");
      expect(sectionOf(manifest(service), wizard("billing"))).toBe("other");
    },
  );
});
