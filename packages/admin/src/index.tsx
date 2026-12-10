import { createRoot, type Root } from "react-dom/client";
import {
  createAuthRuntime,
  type AuthRuntime,
  type AuthState,
} from "@stawi/auth-runtime";
import { AdminRoot } from "./components/AdminRoot.js";
import { ShadowStyleProvider } from "./shadow-host.js";
import { isRtl } from "./i18n/index.js";
import type { AdminWidgetProps } from "./types.js";

// Injected by tsup `define`; "dev" when running from source.
declare const __STAWI_ADMIN_VERSION__: string | undefined;

const ADMIN_VERSION =
  typeof __STAWI_ADMIN_VERSION__ === "string" ? __STAWI_ADMIN_VERSION__ : "dev";

/**
 * Scopes the console asks for when it builds its own runtime. Service
 * audiences come from the OAuth client's configuration (design §2.2).
 */
const ADMIN_SCOPES = ["openid", "profile", "offline_access"] as const;

export interface MountOptions extends AdminWidgetProps {
  /** Where to append the widget host. Defaults to `document.body`. */
  target?: HTMLElement;
  /**
   * The host's auth runtime, shared with its other widgets. A runtime passed
   * in is not destroyed by `unmount()`: the host owns it.
   */
  runtime?: AuthRuntime;
}

export interface MountHandle {
  /** Build version of @stawi/admin. */
  readonly version: string;
  getAuthState(): AuthState;
  /** Removes the console; destroys the runtime only if the console made it. */
  unmount(): void;
}

/** Mounts the admin console as a shadow-DOM island. */
export function mount(options: MountOptions): MountHandle {
  const ownsRuntime = options.runtime === undefined;
  const clientId = options.clientId ?? options.installationId;
  if (ownsRuntime && !clientId) {
    throw new Error(
      "[admin] mount() needs a `runtime`, or an `installationId` / `clientId` to build one.",
    );
  }

  const target = options.target ?? document.body;
  const host = document.createElement("div");
  host.setAttribute("data-stawi-admin", "");
  const theme = options.theme ?? "auto";
  host.setAttribute("data-theme", theme);
  if (isRtl(options.locale)) host.setAttribute("dir", "rtl");
  target.appendChild(host);

  const shadowRoot = host.attachShadow({ mode: "open" });
  const mountPoint = document.createElement("div");
  shadowRoot.appendChild(mountPoint);

  const runtime =
    options.runtime ??
    createAuthRuntime({
      clientId: clientId!,
      installationId: options.installationId,
      idpBaseUrl: options.idpBaseUrl,
      apiBaseUrl: options.apiBaseUrl,
      logoutRedirectUri: options.logoutRedirectUri,
      scopes: [...ADMIN_SCOPES],
    });

  const root: Root = createRoot(mountPoint);
  root.render(
    <ShadowStyleProvider
      shadowRoot={shadowRoot}
      tokens={options.tokens}
      css={options.css}
    >
      <AdminRoot
        runtime={runtime}
        apiBaseUrl={options.apiBaseUrl}
        tenancyApiBaseUrl={options.tenancyApiBaseUrl}
        profileApiBaseUrl={options.profileApiBaseUrl}
        partitionId={options.partitionId}
        signInUrl={options.signInUrl}
        locale={options.locale}
        initialView={options.initialView}
      />
    </ShadowStyleProvider>,
  );

  return {
    version: ADMIN_VERSION,
    getAuthState: () => runtime.getState(),
    unmount() {
      root.unmount();
      host.remove();
      if (ownsRuntime) runtime.destroy();
    },
  };
}

export { AdminRoot } from "./components/AdminRoot.js";
export { adminStyles } from "./styles.js";
export type { AdminRootProps, AdminView, AdminWidgetProps } from "./types.js";
export type {
  AdminWidgetThemedTokens,
  AdminWidgetTokens,
} from "./themes/types.js";
export type {
  AdminField,
  AdminManifest,
  AdminRpc,
  AdminStep,
  AdminWizard,
  FieldType,
  ProbeResult,
  ProbeState,
  WizardScope,
} from "./manifest.js";
export { SUPPORTED_SCHEMA_VERSION } from "./manifest.js";
export { AdminError } from "./services/errors.js";
