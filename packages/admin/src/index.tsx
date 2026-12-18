import { createRoot, type Root } from "react-dom/client";
import {
  createAuthRuntime,
  type AuthRuntime,
  type AuthState,
} from "@stawi/auth-runtime";
import { AdminRoot } from "./components/AdminRoot.js";
import { ShadowStyleProvider } from "./shadow-host.js";
import { isRtl } from "./i18n/index.js";
import type { AdminRootProps, AdminWidgetProps } from "./types.js";
import { createPanelController, wirePanelOpeners } from "./panel/controller.js";
import { PanelHost } from "./panel/PanelHost.js";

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
  /**
   * Panel mode: clicking any element matching this selector opens the
   * panel, at the section its `data-admin-section` names.
   */
  openSelector?: string;
  /**
   * Panel mode: called with `true` when the panel opens and `false` when it
   * closes, however that happens (the handle, Escape, the backdrop, the
   * close button, a hash change). On close the panel's URL hash is already
   * gone. Not called for section changes or in the inline mode.
   */
  onOpenChange?: (open: boolean) => void;
}

export interface MountHandle {
  /** Build version of @stawi/admin. */
  readonly version: string;
  getAuthState(): AuthState;
  /**
   * Panel mode: opens the panel, at `section` when given (`general`,
   * `members`, `authentication`, `payments`, `notifications`, `other`).
   * The inline console is always open, so these do nothing there.
   */
  open(section?: string): void;
  close(): void;
  isOpen(): boolean;
  /**
   * Removes the console; destroys the runtime only if the console made it.
   * The handle is inert afterwards: `open()` and `close()` do nothing,
   * `isOpen()` is false and calling `unmount()` again does nothing.
   */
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

  const rootProps: AdminRootProps = {
    runtime,
    apiBaseUrl: options.apiBaseUrl,
    tenancyApiBaseUrl: options.tenancyApiBaseUrl,
    profileApiBaseUrl: options.profileApiBaseUrl,
    partitionId: options.partitionId,
    signInUrl: options.signInUrl,
    locale: options.locale,
    initialView: options.initialView,
  };
  const isPanel = options.mode === "panel";
  const panel = createPanelController();

  const root: Root = createRoot(mountPoint);
  root.render(
    <ShadowStyleProvider
      shadowRoot={shadowRoot}
      tokens={options.tokens}
      css={options.css}
    >
      {isPanel ? (
        <PanelHost panel={panel} root={rootProps} />
      ) : (
        <AdminRoot {...rootProps} />
      )}
    </ShadowStyleProvider>,
  );
  // Report open/close before wiring the openers: a hash link may open the
  // panel straight away. Reports made while mount() runs wait for a
  // microtask, so the host's callback can already use the handle; any
  // change after that queues behind them, so the host always sees open and
  // close alternate, ending on the panel's state.
  let lastReported = false;
  let mounted = false;
  let delivering = false;
  const queue: boolean[] = [];
  const report = (open: boolean) => {
    try {
      options.onOpenChange?.(open);
    } catch (err) {
      console.error("[admin] onOpenChange threw", err);
    }
  };
  const drain = () => {
    delivering = true;
    while (queue.length > 0) report(queue.shift()!);
    delivering = false;
  };
  const unsubscribe =
    isPanel && options.onOpenChange
      ? panel.subscribe(() => {
          const open = panel.isOpen();
          if (open === lastReported) return;
          lastReported = open;
          const idle = queue.length === 0 && !delivering;
          queue.push(open);
          if (!idle) return; // delivered by the drain already under way or due
          if (mounted) drain();
          else queueMicrotask(drain);
        })
      : () => undefined;
  const unwire = isPanel
    ? wirePanelOpeners(panel, host, options.openSelector)
    : () => undefined;

  mounted = true;
  // After unmount() the handle is inert: nothing opens, nothing is open,
  // and a second unmount() does nothing.
  let unmounted = false;
  return {
    version: ADMIN_VERSION,
    getAuthState: () => runtime.getState(),
    open: (section) => !unmounted && isPanel && panel.open(section),
    close: () => !unmounted && isPanel && panel.close(),
    isOpen: () => !unmounted && (!isPanel || panel.isOpen()),
    unmount() {
      if (unmounted) return;
      // Inert from here on, so a host that reacts to the last `false` (say by
      // calling open()) cannot bring the panel back.
      unmounted = true;
      // An open panel closes first: the host hears a last `false` and our
      // hash leaves the URL.
      if (isPanel && panel.isOpen()) panel.close();
      unsubscribe();
      unwire();
      root.unmount();
      host.remove();
      if (ownsRuntime) runtime.destroy();
    },
  };
}

export { AdminRoot } from "./components/AdminRoot.js";
export { adminStyles } from "./styles.js";
export type {
  AdminRootProps,
  AdminSection,
  AdminView,
  AdminWidgetProps,
} from "./types.js";
export { sectionOf } from "./panel/sections.js";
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
