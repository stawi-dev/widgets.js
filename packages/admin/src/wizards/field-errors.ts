import type { AdminField } from "../manifest.js";
import type { AdminError } from "../services/errors.js";
import { humanise } from "../roles.js";

export interface FieldErrors {
  fields: Record<string, string>;
  /** A message that could not be placed against a field. */
  general?: string;
}

type Obj = Record<string, unknown>;

function sentence(s: string): string {
  const v = s.trim();
  return v.charAt(0).toUpperCase() + v.slice(1);
}

/** `name`, `properties.support_url`, or a protovalidate FieldPath object. */
function violationPath(v: Obj): string | undefined {
  if (typeof v.fieldPath === "string") return v.fieldPath;
  if (typeof v.field === "string") return v.field;
  const elements = (v.field as Obj | undefined)?.elements;
  if (Array.isArray(elements)) {
    return elements
      .map((e) => (e as Obj).fieldName)
      .filter((n): n is string => typeof n === "string")
      .join(".");
  }
  return undefined;
}

function match(fields: AdminField[], path: string): AdminField | undefined {
  const last = path.split(".").pop();
  return (
    fields.find((f) => f.path === path) ??
    fields.find((f) => f.path.split(".").pop() === last)
  );
}

/**
 * Places an InvalidArgument against the step's fields: protovalidate
 * violations from the error details, else a message naming a field key
 * (tenancy says e.g. "support_url must be an https URL").
 */
export function fieldErrorsFrom(
  err: AdminError,
  fields: AdminField[],
): FieldErrors {
  const out: FieldErrors = { fields: {} };
  for (const d of err.details ?? []) {
    const violations = ((d as Obj)?.debug as Obj | undefined)?.violations;
    if (!Array.isArray(violations)) continue;
    for (const v of violations as Obj[]) {
      const path = violationPath(v);
      const field = path ? match(fields, path) : undefined;
      if (field && typeof v.message === "string")
        out.fields[field.path] = sentence(v.message);
    }
  }
  if (Object.keys(out.fields).length > 0) return out;

  const text = err.message
    .replace(/^[a-z_]+:\s*/, "")
    .replace(/^invalid partition properties:\s*/i, "");
  for (const field of fields) {
    const key = field.path.split(".").pop()!;
    const literal = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // Word boundaries only where the key itself starts/ends with a word char.
    const at = text.search(
      new RegExp(
        `${/^\w/.test(key) ? "\\b" : ""}${literal}${/\w$/.test(key) ? "\\b" : ""}`,
      ),
    );
    if (at === -1) continue;
    const rest = text.slice(at + key.length).trim();
    out.fields[field.path] = `${humanise(key)} ${rest}`.trim();
    return out;
  }
  out.general = sentence(text);
  return out;
}
