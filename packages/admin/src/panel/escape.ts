import { createContext, useContext, useEffect, useRef } from "react";

/** Handles Escape before the panel would close; true when it did. */
export type EscapeHandler = () => boolean;

/** Lets content inside the panel take Escape first (innermost wins). */
export const PanelEscapeContext = createContext<{
  push: (h: EscapeHandler) => () => void;
} | null>(null);

/** While `active`, Escape inside the panel calls `handler` first. */
export function usePanelEscape(active: boolean, handler: EscapeHandler): void {
  const ctx = useContext(PanelEscapeContext);
  const latest = useRef(handler);
  latest.current = handler;
  useEffect(() => {
    if (!ctx || !active) return;
    return ctx.push(() => latest.current());
  }, [ctx, active]);
}

/** True inside the panel: Escape has a meaning there beyond the page. */
export function useInPanel(): boolean {
  return useContext(PanelEscapeContext) !== null;
}

const EDITABLE =
  "input, textarea, select, [contenteditable]:not([contenteditable='false'])";

/**
 * Escape the panel must leave alone: typed in an editable control (it
 * clears or cancels there), pressed inside a `[data-no-escape]` region, or
 * pressed while another modal dialog is open inside the panel.
 */
export function ignoreEscape(e: KeyboardEvent, panel: Element): boolean {
  const path = e.composedPath();
  const origin = path[0];
  if (origin instanceof Element && origin.matches(EDITABLE)) return true;
  if (
    path.some((n) => n instanceof Element && n.hasAttribute("data-no-escape"))
  )
    return true;
  return panel.querySelector('[role="dialog"][aria-modal="true"]') !== null;
}
