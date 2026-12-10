import { isSection, type AdminSection } from "./sections.js";

export interface PanelState {
  open: boolean;
  section: AdminSection | null;
}

/** `#stawi-admin` or `#stawi-admin/<section>`. */
const HASH = /^#stawi-admin(?:\/([\w-]*))?$/;

/**
 * Keeps `#stawi-admin[/<section>]` in the URL while the panel is open, so a
 * reload, a sign-in round trip or Back/Forward brings it back where it was.
 * `replaceState` fires no `hashchange` and adds no history entry.
 */
function syncHash(section: AdminSection | null): void {
  if (typeof location === "undefined") return;
  const want = section ? `#stawi-admin/${section}` : "#stawi-admin";
  if (location.hash === want) return;
  history.replaceState(
    history.state,
    "",
    location.pathname + location.search + want,
  );
}

/** Open/close state for the floating panel, shared by mount() and React. */
export function createPanelController() {
  let state: PanelState = { open: false, section: null };
  const subs = new Set<() => void>();
  const set = (next: PanelState) => {
    state = next;
    if (next.open) syncHash(next.section);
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
      set({ open: false, section: null });
      // Drop our own hash so the same link opens the panel again.
      if (typeof location !== "undefined" && HASH.test(location.hash)) {
        history.replaceState(
          history.state,
          "",
          location.pathname + location.search,
        );
      }
    },
    setSection(section: AdminSection | null) {
      if (state.open) set({ ...state, section });
    },
    isOpen: () => state.open,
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
  // Our hash opens the panel; any other hash (Back past it, a host link)
  // closes it.
  const fromHash = () => {
    const m = HASH.exec(location.hash);
    if (m) panel.open(m[1]);
    else panel.close();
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
