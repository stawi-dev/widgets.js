import type { AuthRuntime } from "@stawi/auth-runtime";
import type { AdminWidgetThemedTokens } from "./themes/types.js";

/** Views the console can show. */
export type AdminView = "users" | "setup";

/** Props for `<AdminRoot>`, the console without its shadow-DOM wrapper. */
export interface AdminRootProps {
  /** Auth runtime that signs every request. */
  runtime: AuthRuntime;
  /** API gateway base, e.g. `https://api.stawi.org`. */
  apiBaseUrl: string;
  /** Overrides `<apiBaseUrl>/tenancy`. */
  tenancyApiBaseUrl?: string;
  /** Overrides `<apiBaseUrl>/profile`. */
  profileApiBaseUrl?: string;
  /**
   * Starting partition for a platform operator. Everyone else is always
   * pinned to the partition in their token, whatever this says.
   */
  partitionId?: string;
  /** Where invited people sign in. Defaults to the host page's origin. */
  signInUrl?: string;
  /** BCP-47 locale; `en` and `sw` ship. */
  locale?: string;
  initialView?: AdminView;
}

/** Options for `mount()` and the script-tag auto-mount. */
export interface AdminWidgetProps extends Omit<AdminRootProps, "runtime"> {
  /** OAuth client id; defaults to `installationId`. */
  clientId?: string;
  installationId?: string;
  idpBaseUrl?: string;
  logoutRedirectUri?: string;
  theme?: "light" | "dark" | "auto";
  /** Host design tokens (`--aiw-*`), shared with the other Stawi widgets. */
  tokens?: AdminWidgetThemedTokens;
  /** Extra CSS appended inside the shadow root. */
  css?: string;
}
