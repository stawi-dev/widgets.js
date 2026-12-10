import { describe, it, expect } from "vitest";
import { bindingRequest } from "../../wizards/binding.js";
import {
  buildSaveRequest,
  getPath,
  initialValue,
  isSecretSet,
  setPath,
  unwrapData,
} from "../../wizards/values.js";
import { validateField } from "../../wizards/validate.js";
import { parseProbe } from "../../wizards/probe.js";
import { parseManifests } from "../../wizards/manifests.js";
import { fieldErrorsFrom } from "../../wizards/field-errors.js";
import { AdminError } from "../../services/errors.js";
import { translator } from "../../i18n/index.js";
import type { AdminField } from "../../manifest.js";
import tenancyManifest from "../fixtures/tenancy-manifest.json";

const t = translator("en");
const GET = "/tenancy.v1.TenancyService/GetPartition";
const UPDATE = "/tenancy.v1.TenancyService/UpdatePartition";
const f = (
  path: string,
  type: AdminField["type"],
  extra: Partial<AdminField> = {},
): AdminField => ({
  path,
  type,
  ...extra,
});

describe("partition binding", () => {
  it("uses id for GetPartition and UpdatePartition", () => {
    expect(bindingRequest(GET, "acme")).toEqual({ id: "acme" });
    expect(bindingRequest(UPDATE, "acme")).toEqual({ id: "acme" });
  });
  it("uses partitionId for everything else", () => {
    expect(
      bindingRequest("/tenancy.v1.TenancyService/CheckPartitionSetup", "acme"),
    ).toEqual({
      partitionId: "acme",
    });
    expect(
      bindingRequest(
        "/checkout.v1.CheckoutService/GetPartitionMethods",
        "acme",
      ),
    ).toEqual({
      partitionId: "acme",
    });
  });
});

describe("values", () => {
  it("reads and writes dot paths", () => {
    const o: Record<string, unknown> = {};
    setPath(o, "properties.branding_name", "Acme");
    expect(o).toEqual({ properties: { branding_name: "Acme" } });
    expect(getPath(o, "properties.branding_name")).toBe("Acme");
    expect(getPath(o, "properties.missing.deep")).toBeUndefined();
  });

  it("unwraps a data object, or takes the response as is", () => {
    expect(unwrapData({ data: { id: "a" } })).toEqual({ id: "a" });
    expect(unwrapData({ id: "b" })).toEqual({ id: "b" });
    expect(unwrapData(undefined)).toEqual({});
  });

  it("prefills by type and never prefills a secret", () => {
    const data = {
      name: "Acme",
      n: 3,
      on: true,
      list: ["KES"],
      key: { set: true },
      raw: "s3cret",
    };
    expect(initialValue(f("name", "TEXT"), data)).toBe("Acme");
    expect(initialValue(f("n", "NUMBER"), data)).toBe("3");
    expect(initialValue(f("on", "BOOL"), data)).toBe(true);
    expect(initialValue(f("list", "ORDERED_LIST"), data)).toEqual(["KES"]);
    expect(initialValue(f("missing", "CONTACT"), data)).toEqual([]);
    expect(initialValue(f("key", "SECRET"), data)).toBe("");
    expect(initialValue(f("raw", "SECRET"), data)).toBe("");
    expect(isSecretSet(f("key", "SECRET"), data)).toBe(true);
    expect(isSecretSet(f("raw", "SECRET"), data)).toBe(true);
    expect(isSecretSet(f("missing", "SECRET"), data)).toBe(false);
    expect(isSecretSet(f("off", "SECRET"), { off: { set: false } })).toBe(
      false,
    );
  });
});

describe("save request", () => {
  const loaded = {
    id: "acme",
    name: "Acme",
    description: "Acme farms in Nakuru",
    tenantId: "t1",
    state: "ACTIVE",
    createdAt: "2026-01-01T00:00:00Z",
    domain: "acme.example",
    version: 7,
    properties: {
      branding_name: "Old",
      legacy_key: "x",
      support_url: "https://old",
    },
  };

  it("sends UpdatePartition only its allowed fields, with id and version", () => {
    const req = buildSaveRequest({
      procedure: UPDATE,
      partitionId: "acme",
      data: loaded,
      fields: [f("name", "TEXT"), f("description", "TEXT")],
      values: { name: "Acme Ltd", description: "Acme farms in Nakuru" },
    });
    expect(req).toEqual({
      id: "acme",
      name: "Acme Ltd",
      description: "Acme farms in Nakuru",
      version: 7,
    });
  });

  it("sends only the step's property keys; a cleared stored key becomes null", () => {
    const req = buildSaveRequest({
      procedure: UPDATE,
      partitionId: "acme",
      data: loaded,
      fields: [
        f("properties.branding_name", "TEXT"),
        f("properties.support_url", "URL"),
        f("properties.support_email", "EMAIL"),
      ],
      values: {
        "properties.branding_name": "Acme",
        "properties.support_url": "",
        "properties.support_email": "",
      },
    });
    expect(req).toEqual({
      id: "acme",
      name: "Acme",
      description: "Acme farms in Nakuru",
      version: 7,
      properties: { branding_name: "Acme", support_url: null },
    });
  });

  it("sends an empty string for a cleared allow-listed scalar, not the old value", () => {
    const req = buildSaveRequest({
      procedure: UPDATE,
      partitionId: "acme",
      data: loaded,
      fields: [f("name", "TEXT"), f("description", "TEXT")],
      values: { name: "Acme", description: "  " },
    });
    expect(req.description).toBe("");
    expect(req.name).toBe("Acme");
  });

  it("adds id and version to a generic save only when the load returned them", () => {
    const req = buildSaveRequest({
      procedure: "/x.v1.X/SaveThing",
      partitionId: "acme",
      data: { title: "old" },
      fields: [f("title", "TEXT")],
      values: { title: "new" },
    });
    expect(req).toEqual({ partitionId: "acme", title: "new" });
  });

  it("falls back to the partition id when the load returned none", () => {
    const req = buildSaveRequest({
      procedure: UPDATE,
      partitionId: "acme",
      data: {},
      fields: [f("name", "TEXT")],
      values: { name: "Acme" },
    });
    expect(req).toEqual({ id: "acme", name: "Acme" });
  });

  it("builds a generic save from the binding, id/version and the field paths", () => {
    const req = buildSaveRequest({
      procedure: "/checkout.v1.CheckoutService/UpdatePartitionMethods",
      partitionId: "acme",
      data: {
        id: "m1",
        version: 2,
        createdAt: "x",
        methods: ["MPESA"],
        threshold: 5,
        live: false,
      },
      fields: [
        f("methods", "ORDERED_LIST"),
        f("threshold", "NUMBER"),
        f("live", "BOOL"),
        f("credentials.api_key", "SECRET"),
        f("note", "TEXT"),
      ],
      values: {
        methods: ["CARD", "MPESA"],
        threshold: "10",
        live: true,
        "credentials.api_key": "",
        note: "",
      },
    });
    expect(req).toEqual({
      partitionId: "acme",
      id: "m1",
      version: 2,
      methods: ["CARD", "MPESA"],
      threshold: 10,
      live: true,
    });
  });

  it("includes a secret only when one was typed", () => {
    const req = buildSaveRequest({
      procedure: "/x.v1.X/SetKey",
      partitionId: "acme",
      data: {},
      fields: [f("credentials.api_key", "SECRET")],
      values: { "credentials.api_key": "sk_live_1" },
    });
    expect(req).toEqual({
      partitionId: "acme",
      credentials: { api_key: "sk_live_1" },
    });
  });
});

describe("validateField", () => {
  it("checks required and pattern", () => {
    expect(validateField(f("a", "TEXT", { required: true }), "  ", t)).toBe(
      "This field is required.",
    );
    expect(
      validateField(f("a", "ORDERED_LIST", { required: true }), [], t),
    ).toBe("This field is required.");
    expect(
      validateField(f("a", "TEXT", { pattern: "[a-z]+" }), "abc1", t),
    ).toBe("This doesn't match the expected format.");
    expect(
      validateField(f("a", "TEXT", { pattern: "[a-z]+" }), "abc", t),
    ).toBeNull();
    expect(validateField(f("a", "TEXT"), "", t)).toBeNull();
  });

  it("checks each typed format", () => {
    expect(validateField(f("a", "EMAIL"), "x@", t)).toMatch(/email/);
    expect(validateField(f("a", "URL"), "ftp://x", t)).toMatch(/https/);
    expect(
      validateField(f("a", "URL"), "https://acme.example/logo.png", t),
    ).toBeNull();
    expect(validateField(f("a", "COLOUR"), "#12345", t)).toMatch(/#rrggbb/);
    expect(validateField(f("a", "COLOUR"), "#1a2B3c", t)).toBeNull();
    expect(validateField(f("a", "CURRENCY"), "kes", t)).toMatch(/ISO 4217/);
    expect(validateField(f("a", "LOCALE"), "english", t)).toMatch(/en-KE/);
    expect(validateField(f("a", "LOCALE"), "sw-KE", t)).toBeNull();
    expect(validateField(f("a", "NUMBER"), "1e", t)).toMatch(/number/);
    expect(
      validateField(f("a", "ORDERED_LIST", { options: ["A", "B"] }), ["C"], t),
    ).toMatch(/C/);
  });
});

describe("parseProbe", () => {
  it("accepts a wrapped or top-level ProbeResult", () => {
    expect(parseProbe({ result: { state: "COMPLETE" } })).toEqual({
      state: "COMPLETE",
    });
    expect(parseProbe({ state: "INCOMPLETE", message: "Add a logo" })).toEqual({
      state: "INCOMPLETE",
      message: "Add a logo",
    });
  });
  it("treats an unknown answer as an error", () => {
    expect(parseProbe({}).state).toBe("ERROR");
    expect(parseProbe({ result: { state: "STATE_UNSPECIFIED" } }).state).toBe(
      "ERROR",
    );
  });
});

describe("parseManifests", () => {
  const platform = {
    schemaVersion: 1,
    service: "service_checkout",
    audiencePath: "/checkout",
    wizards: [
      { id: "platform-account", title: "Platform account", scope: "PLATFORM" },
      { id: "methods", title: "Payment methods", scope: "PARTITION" },
    ],
  };

  it("keeps the real tenancy manifest as is", () => {
    const { manifests, outdated } = parseManifests([tenancyManifest], {
      isOperator: false,
    });
    expect(outdated).toEqual([]);
    expect(manifests[0]!.wizards![0]!.steps!.map((s) => s.id)).toEqual([
      "details",
      "branding",
      "locale",
    ]);
  });

  it("hides PLATFORM wizards from non-operators", () => {
    expect(
      parseManifests([platform], {
        isOperator: false,
      }).manifests[0]!.wizards!.map((w) => w.id),
    ).toEqual(["methods"]);
    expect(
      parseManifests([platform], {
        isOperator: true,
      }).manifests[0]!.wizards!.map((w) => w.id),
    ).toEqual(["platform-account", "methods"]);
  });

  it("refuses a schema newer than this build", () => {
    const { manifests, outdated } = parseManifests(
      [{ ...platform, schemaVersion: 2 }, tenancyManifest],
      { isOperator: true },
    );
    expect(outdated).toEqual(["service_checkout"]);
    expect(manifests.map((m) => m.service)).toEqual(["service_tenancy"]);
  });

  it("accepts only integer schema versions from 1 to the supported one", () => {
    const at = (schemaVersion: unknown) =>
      parseManifests([{ ...platform, schemaVersion }], { isOperator: true });
    expect(at(1).manifests).toHaveLength(1);
    for (const bad of [0, -1, 1.5, "1", undefined, null, Number.NaN]) {
      const r = at(bad);
      expect(r.manifests).toEqual([]);
      expect(r.outdated).toEqual([]);
    }
    expect(at(2).outdated).toEqual(["service_checkout"]);
  });

  it("drops services left with no wizards and malformed entries", () => {
    const onlyPlatform = { ...platform, wizards: [platform.wizards[0]] };
    expect(
      parseManifests([onlyPlatform, null, "x"], { isOperator: false })
        .manifests,
    ).toEqual([]);
  });
});

describe("fieldErrorsFrom", () => {
  const fields = [f("properties.support_url", "URL"), f("name", "TEXT")];

  it("places a tenancy property error against its field", () => {
    const err = new AdminError(
      "invalid_argument",
      "invalid_argument: invalid partition properties: support_url must be an https URL",
    );
    expect(fieldErrorsFrom(err, fields)).toEqual({
      fields: { "properties.support_url": "Support url must be an https URL" },
    });
  });

  it("reads protovalidate violations from the error details", () => {
    const err = new AdminError(
      "invalid_argument",
      "invalid_argument: validation error",
    );
    err.details = [
      {
        type: "buf.validate.Violations",
        debug: {
          violations: [
            {
              field: { elements: [{ fieldName: "name" }] },
              message: "value length must be at least 3 characters",
            },
          ],
        },
      },
    ];
    expect(fieldErrorsFrom(err, fields).fields).toEqual({
      name: "Value length must be at least 3 characters",
    });
  });

  it("treats a manifest key as literal text, not a pattern", () => {
    const odd = [f("limits.fee(kes)", "NUMBER"), f("limits.a+b", "NUMBER")];
    const err = new AdminError(
      "invalid_argument",
      "invalid_argument: a+b must be positive",
    );
    expect(fieldErrorsFrom(err, odd).fields).toEqual({
      "limits.a+b": "A+b must be positive",
    });
  });

  it("leaves an unplaceable message as a general one", () => {
    const err = new AdminError(
      "invalid_argument",
      "invalid_argument: something odd",
    );
    expect(fieldErrorsFrom(err, fields)).toEqual({
      fields: {},
      general: "Something odd",
    });
  });
});
