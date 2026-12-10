import { mount, type MountOptions } from "./index.js";
import type { AdminWidgetThemedTokens } from "./themes/types.js";

// The IIFE global (`window.StawiAdmin`) carries the whole public API.
export * from "./index.js";

const THEMES = new Set(["light", "dark", "auto"]);

function parseJson<T>(name: string, raw: string | null): T | undefined {
  if (!raw) return undefined;
  try {
    return JSON.parse(raw) as T;
  } catch (err) {
    console.error(`[admin] ${name} is not valid JSON; ignored`, err);
    return undefined;
  }
}

/** Mount options from the script tag's `data-*` attributes; null if unusable. */
export function optionsFromScript(
  script: HTMLScriptElement,
): MountOptions | null {
  const attr = (name: string) =>
    script.getAttribute(`data-${name}`) ?? undefined;
  const apiBaseUrl = attr("api-base-url");
  if (!apiBaseUrl) {
    // A bare script tag means the host will call `StawiAdmin.mount()` itself.
    const configured = script
      .getAttributeNames()
      .some((n) => n.startsWith("data-"));
    if (configured)
      console.error("[admin] Missing data-api-base-url on the script tag.");
    return null;
  }
  const theme = attr("theme");
  return {
    apiBaseUrl,
    installationId: attr("installation-id"),
    clientId: attr("client-id"),
    idpBaseUrl: attr("idp-base-url"),
    logoutRedirectUri: attr("logout-redirect-uri"),
    tenancyApiBaseUrl: attr("tenancy-api-base-url"),
    profileApiBaseUrl: attr("profile-api-base-url"),
    partitionId: attr("partition-id"),
    signInUrl: attr("sign-in-url"),
    locale: attr("locale"),
    theme:
      theme && THEMES.has(theme) ? (theme as MountOptions["theme"]) : "auto",
    tokens: parseJson<AdminWidgetThemedTokens>(
      "data-tokens",
      script.getAttribute("data-tokens"),
    ),
    css: attr("css"),
    mode: attr("mode") === "panel" ? "panel" : undefined,
    openSelector: attr("open-selector"),
  };
}

/** Mounts from a script tag; a module import has no current script and skips. */
export function autoMount(
  script = (typeof document !== "undefined"
    ? document.currentScript
    : null) as HTMLScriptElement | null,
): void {
  if (!script) return;
  const options = optionsFromScript(script);
  if (!options) return;
  // A target element named by data-target wins; otherwise the body.
  const go = () => {
    const sel = script.getAttribute("data-target");
    const target = sel
      ? (document.querySelector(sel) as HTMLElement | null)
      : null;
    mount({ ...options, target: target ?? undefined });
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", go, { once: true });
  } else {
    go();
  }
}

autoMount();
