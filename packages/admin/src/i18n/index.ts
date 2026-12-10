import en from "./en.json";
import sw from "./sw.json";

type Table = Record<string, string>;
const tables: Record<string, Table> = { en: en as Table, sw: sw as Table };

export type Translator = (
  key: string,
  vars?: Record<string, string | number>,
) => string;

/**
 * Translator for a BCP-47 locale: falls back to the base language
 * ("sw-KE" → "sw"), then English, then the key itself.
 */
export function translator(locale?: string): Translator {
  const raw = (locale ?? "en").toLowerCase();
  const base = raw.split("-")[0] ?? "en";
  const primary = tables[raw] ?? tables[base] ?? tables.en!;
  const english = tables.en!;
  return (key, vars) => {
    let s = primary[key] ?? english[key] ?? key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        s = s.split(`{{${k}}}`).join(String(v));
      }
    }
    return s;
  };
}

/** True when the locale is written right-to-left. */
export function isRtl(locale?: string): boolean {
  const l = (locale ?? "en").toLowerCase().split("-")[0] ?? "";
  return l === "ar" || l === "he" || l === "fa" || l === "ur";
}
