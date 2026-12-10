/** Used when the runtime has no Intl.supportedValuesOf. Africa first. */
const FALLBACK = [
  "KES",
  "UGX",
  "TZS",
  "RWF",
  "BIF",
  "ETB",
  "SSP",
  "SOS",
  "DJF",
  "NGN",
  "GHS",
  "XOF",
  "XAF",
  "ZAR",
  "ZMW",
  "MWK",
  "MZN",
  "BWP",
  "NAD",
  "EGP",
  "MAD",
  "USD",
  "EUR",
  "GBP",
  "AED",
  "INR",
  "CNY",
];

let cached: string[] | null = null;

/** ISO 4217 codes the runtime knows, sorted. */
export function currencyCodes(): string[] {
  if (cached) return cached;
  const intl = Intl as unknown as {
    supportedValuesOf?: (k: string) => string[];
  };
  try {
    cached = intl.supportedValuesOf
      ? intl.supportedValuesOf("currency")
      : [...FALLBACK].sort();
  } catch {
    cached = [...FALLBACK].sort();
  }
  return cached;
}

/** Language tags offered as suggestions for LOCALE fields. */
export const LOCALE_SUGGESTIONS = [
  "en",
  "en-KE",
  "en-UG",
  "en-TZ",
  "en-NG",
  "en-GH",
  "en-ZA",
  "sw",
  "sw-KE",
  "sw-TZ",
  "fr",
  "fr-RW",
  "rw",
  "lg",
  "am",
  "so",
  "ar",
  "pt",
  "zu",
];
