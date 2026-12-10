/**
 * Admin manifests (design §3). Services publish these through tenancy;
 * the Setup section will render one wizard per entry from
 * `ListAdminManifests`. Field names follow the proto's Connect JSON form.
 */

export type WizardScope = "SCOPE_UNSPECIFIED" | "PLATFORM" | "PARTITION";

export type FieldType =
  | "FIELD_TYPE_UNSPECIFIED"
  | "TEXT"
  | "EMAIL"
  | "URL"
  | "COLOUR"
  | "LOCALE"
  | "CURRENCY"
  | "ENUM"
  | "BOOL"
  | "NUMBER"
  | "SECRET"
  | "ORDERED_LIST"
  | "CONTACT"
  | "TEMPLATE_BODY";

export interface AdminRpc {
  /** e.g. `/checkout.v1.CheckoutService/UpdatePartitionMethods`. */
  procedure: string;
  label?: string;
  /** Sensitive action: needs a sign-in from the last five minutes. */
  reauth?: boolean;
}

export interface AdminField {
  /** JSON path in the request. */
  path: string;
  type: FieldType;
  required?: boolean;
  pattern?: string;
  /** For ENUM and ORDERED_LIST. */
  options?: string[];
  help?: string;
}

export interface AdminStep {
  id: string;
  title: string;
  load?: AdminRpc;
  save?: AdminRpc;
  actions?: AdminRpc[];
  fields?: AdminField[];
}

export interface AdminWizard {
  id: string;
  title: string;
  scope: WizardScope;
  /**
   * Settings panel section: `general`, `members`, `authentication`,
   * `payments`, `notifications` or `other` (any case). Unset or unknown
   * values fall back to the service's usual section, then `other`.
   */
  section?: string;
  /** Returns a ProbeResult. */
  check?: AdminRpc;
  steps?: AdminStep[];
}

export interface AdminManifest {
  /** The widget refuses versions above the one it understands. */
  schemaVersion: number;
  /** The service's permission namespace. */
  service: string;
  /** e.g. `/checkout`. */
  audiencePath: string;
  wizards?: AdminWizard[];
}

export type ProbeState =
  "STATE_UNSPECIFIED" | "COMPLETE" | "INCOMPLETE" | "ERROR";

export interface ProbeResult {
  state: ProbeState;
  message?: string;
}

/** Highest `schemaVersion` this build can render. */
export const SUPPORTED_SCHEMA_VERSION = 1;
