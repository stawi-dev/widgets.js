import { isSection, type AdminSection } from "./sections.js";

export interface PanelState {
  open: boolean;
  section: AdminSection | null;
}

/** `#stawi-admin` or `#stawi-admin/<section>`. */
const HASH = /^#stawi-admin(?:\/([\w-]*))?$/;

const hasLocation = () => typeof location !== "undefined";

function replaceHash(hash: string): void {
  history.replaceState(
    history.state,
    "",
    location.pathname + location.search + hash,
  );
}

/**
 * Open/close state for the floating panel, shared by mount() and React.
 *
 * While open, the URL hash follows the section (`#stawi-admin[/<section>]`)
 * so a reload, a sign-in round trip or Back/Forward brings the panel back.
 * That only happens when the hash was empty or already ours at open: a
 * host that routes by hash (`#/dashboard`) keeps its hash untouched, and
 * deep links and sign-in restore simply do not apply there.
 * `replaceState` fires no `hashchange` and adds no history entry.
 */
export function createPanelController() {
  let state: PanelState = { open: false, section: null };
  // True while the URL hash is ours to write and to remove.
  let ownsHash = false;
  const subs = new Set<() => void>();
  const set = (next: PanelState) => {
    if (next.open && !state.open && hasLocation())
      ownsHash = location.hash === "" || HASH.test(location.hash);
    state = next;
    if (next.open && ownsHash) {
      const want = next.section
        ? `#stawi-admin/${next.section}`
        : "#stawi-admin";
      if (location.hash !== want) replaceHash(want);
    }
    subs.forEach((fn) => fn());
  };
  return {
    get: () => state,
    subscribe(fn: () => void) {
      subs.add(fn);
      return () => void subs.delete(fn);
    },
    /** Unknown section ids open the panel at its section list. */
    open(section?: string) {
      const s = isSection(section)
        ? section
        : state.open
          ? state.section
          : null;
      set({ open: true, section: s });
    },
    close() {
      if (!state.open) return;
      const strip = ownsHash && hasLocation() && HASH.test(location.hash);
      ownsHash = false;
      // Drop our hash so the same link opens the panel again, before anyone
      // hears of the close, so they read the URL as it now is.
      if (strip) replaceHash("");
      set({ open: false, section: null });
    },
    setSection(section: AdminSection | null) {
      if (state.open) set({ ...state, section });
    },
    isOpen: () => state.open,
    /** True while the open panel is the one writing the URL hash. */
    ownsHash: () => state.open && ownsHash,
  };
}

export type PanelController = ReturnType<typeof createPanelController>;

/**
 * Opens the panel from the URL hash now and on every hash change, and from
 * clicks on elements matching `openSelector` (their `data-admin-section`
 * names the section). Returns the cleanup.
 */
export function wirePanelOpeners(
  panel: PanelController,
  host: Element,
  openSelector?: string,
): () => void {
  // Our hash opens the panel. Moving off it (Back past it, a host link)
  // closes a panel that was following the hash; a hash-routed host's own
  // route changes leave a panel it opened alone.
  const fromHash = () => {
    const m = HASH.exec(location.hash);
    if (m) panel.open(m[1]);
    else if (panel.ownsHash()) panel.close();
  };
  fromHash();
  window.addEventListener("hashchange", fromHash);

  let selector = openSelector;
  if (selector) {
    try {
      document.querySelector(selector);
    } catch {
      console.error(`[admin] data-open-selector "${selector}" is not valid`);
      selector = undefined;
    }
  }
  const onClick = (e: MouseEvent) => {
    if (!selector) return;
    // Clicks inside the widget are retargeted to its host, which a broad
    // selector may match; they are never opener clicks.
    const path = e.composedPath();
    if (path.includes(host)) return;
    const el = path.find(
      (n): n is Element => n instanceof Element && n.matches(selector),
    );
    if (!el) return;
    e.preventDefault();
    panel.open(el.getAttribute("data-admin-section") ?? undefined);
  };
  if (selector) document.addEventListener("click", onClick);

  return () => {
    window.removeEventListener("hashchange", fromHash);
    document.removeEventListener("click", onClick);
  };
}
