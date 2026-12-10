import type { AdminField } from "../manifest.js";
import { bindingRequest } from "./binding.js";

/** A field's value while it is being edited. */
export type FieldValue = string | boolean | string[];

export type Values = Record<string, FieldValue>;
type Obj = Record<string, unknown>;

const LIST_TYPES = new Set(["ORDERED_LIST", "CONTACT"]);

function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function getPath(obj: unknown, path: string): unknown {
  let cur: unknown = obj;
  for (const key of path.split(".")) {
    if (!isObj(cur)) return undefined;
    cur = cur[key];
  }
  return cur;
}

export function setPath(obj: Obj, path: string, value: unknown): void {
  const keys = path.split(".");
  let cur = obj;
  for (const key of keys.slice(0, -1)) {
    if (!isObj(cur[key])) cur[key] = {};
    cur = cur[key] as Obj;
  }
  cur[keys[keys.length - 1]!] = value;
}

/** A load response's `data` object, or the response itself. */
export function unwrapData(res: unknown): Obj {
  if (isObj(res) && isObj(res.data)) return res.data;
  return isObj(res) ? res : {};
}

/** The form's starting value for a field. Secrets always start empty. */
export function initialValue(field: AdminField, data: Obj): FieldValue {
  const raw = getPath(data, field.path);
  if (field.type === "SECRET") return "";
  if (field.type === "BOOL") return raw === true;
  if (LIST_TYPES.has(field.type)) {
    return Array.isArray(raw)
      ? raw.filter((x): x is string => typeof x === "string")
      : [];
  }
  if (typeof raw === "string") return raw;
  if (typeof raw === "number") return String(raw);
  return "";
}

/** True when the load reports a stored secret (a value or set-metadata). */
export function isSecretSet(field: AdminField, data: Obj): boolean {
  const raw = getPath(data, field.path);
  if (typeof raw === "string") return raw.length > 0;
  if (raw === true) return true;
  if (isObj(raw)) return raw.set !== false && Object.keys(raw).length > 0;
  return false;
}

function isEmpty(v: FieldValue | undefined): boolean {
  return (
    v === undefined ||
    (typeof v === "string" && v.trim() === "") ||
    (Array.isArray(v) && v.length === 0)
  );
}

/** The JSON value a field contributes, or undefined to leave it out. */
function wireValue(field: AdminField, v: FieldValue | undefined): unknown {
  if (field.type === "BOOL") return v === true;
  if (isEmpty(v)) return undefined;
  if (field.type === "NUMBER") return Number(v);
  if (typeof v === "string") return v.trim();
  return v;
}

/**
 * Request fields known save procedures accept. UpdatePartition rejects the
 * read-only parts of a PartitionObject, so only these are copied from the load.
 */
const SAVE_ALLOW: Record<string, string[]> = {
  "/tenancy.v1.TenancyService/UpdatePartition": [
    "id",
    "name",
    "description",
    "version",
  ],
};

export interface SaveInput {
  procedure: string;
  partitionId: string;
  /** The load's `data`. */
  data: Obj;
  fields: AdminField[];
  values: Values;
}

/**
 * Builds a save request from what was loaded plus the edited values.
 *
 * Known procedures copy their allowed fields (id, version, …) from the load.
 * `properties.*` fields are sent as a partial map: tenancy merges it into the
 * stored properties, and validates only the keys sent, so unrelated stored
 * keys are never re-sent. A cleared property that was stored becomes `null`
 * (removed). Other procedures get the partition binding, id and version from
 * the load, and the step's own fields.
 */
export function buildSaveRequest(input: SaveInput): Obj {
  const { procedure, partitionId, data, fields, values } = input;
  const allow = SAVE_ALLOW[procedure];
  const req: Obj = {};

  if (allow) {
    for (const key of allow) if (data[key] !== undefined) req[key] = data[key];
    if (allow.includes("id") && !req.id) {
      Object.assign(req, bindingRequest(procedure, partitionId));
    }
  } else {
    Object.assign(req, bindingRequest(procedure, partitionId));
    if (data.id !== undefined) req.id = data.id;
    if (data.version !== undefined) req.version = data.version;
  }

  for (const field of fields) {
    const value = wireValue(field, values[field.path]);
    if (value !== undefined) {
      setPath(req, field.path, value);
      continue;
    }
    // A cleared allow-listed scalar was copied from the load above; send
    // the cleared value instead of silently re-sending the old one.
    if (allow && allow.includes(field.path)) {
      req[field.path] = "";
      continue;
    }
    // A property map merges server-side: clearing a stored key means null.
    if (
      allow &&
      field.type !== "SECRET" &&
      field.path.startsWith("properties.") &&
      getPath(data, field.path) !== undefined
    ) {
      setPath(req, field.path, null);
    }
  }
  return req;
}
