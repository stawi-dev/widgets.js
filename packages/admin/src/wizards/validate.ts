import type { AdminField } from "../manifest.js";
import type { Translator } from "../i18n/index.js";
import type { FieldValue } from "./values.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const COLOUR = /^#[0-9a-fA-F]{6}$/;
const CURRENCY = /^[A-Z]{3}$/;
const LOCALE = /^[a-z]{2,3}(-[A-Z]{2})?$/;

function isUrl(v: string): boolean {
  try {
    const u = new URL(v);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

/** The manifest's rules for one field: required, pattern, then its type. */
export function validateField(
  field: AdminField,
  value: FieldValue,
  t: Translator,
): string | null {
  if (typeof value === "boolean") return null;
  if (Array.isArray(value)) {
    if (field.required && value.length === 0) return t("field.required");
    const bad = field.options?.length
      ? value.find((v) => !field.options!.includes(v))
      : undefined;
    return bad ? t("field.notAnOption", { value: bad }) : null;
  }
  const v = value.trim();
  if (!v)
    return field.required && field.type !== "SECRET"
      ? t("field.required")
      : null;
  if (field.pattern) {
    try {
      if (!new RegExp(`^(?:${field.pattern})$`).test(v))
        return t("field.pattern");
    } catch {
      // A malformed pattern is the manifest's bug; the server still validates.
    }
  }
  switch (field.type) {
    case "EMAIL":
      return EMAIL.test(v) ? null : t("field.email");
    case "URL":
      return isUrl(v) ? null : t("field.url");
    case "COLOUR":
      return COLOUR.test(v) ? null : t("field.colour");
    case "CURRENCY":
      return CURRENCY.test(v) ? null : t("field.currency");
    case "LOCALE":
      return LOCALE.test(v) ? null : t("field.locale");
    case "NUMBER":
      return Number.isFinite(Number(v)) ? null : t("field.number");
    case "ENUM":
      return field.options?.length && !field.options.includes(v)
        ? t("field.notAnOption", { value: v })
        : null;
  }
  return null;
}
