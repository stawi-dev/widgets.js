import { useEffect, type RefObject } from "react";

const FOCUSABLE = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

/** The focused element, looking through a shadow root when there is one. */
function activeIn(node: Node): Element | null {
  const root = node.getRootNode() as Document | ShadowRoot;
  return root.activeElement ?? document.activeElement;
}

/**
 * The element that really has focus, through every open shadow root: an
 * opener inside another widget (say a profile menu) is found, not its host.
 */
function deepestActive(): HTMLElement | null {
  let el = document.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  return el as HTMLElement | null;
}

/**
 * While `active`: focus moves into the container, Tab and Shift-Tab cycle
 * inside it, and focus returns to where it was when the trap ends.
 */
export function useFocusTrap(
  ref: RefObject<HTMLElement | null>,
  active: boolean,
): void {
  useEffect(() => {
    if (!active) return;
    const box = ref.current;
    if (!box) return;
    const previous = deepestActive();
    const items = () =>
      Array.from(box.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.getAttribute("aria-hidden") !== "true",
      );
    const initial =
      box.querySelector<HTMLElement>("[data-autofocus]") ?? items()[0];
    if (!box.contains(activeIn(box))) initial?.focus();

    const onKey = (e: KeyboardEvent) => {
      // A dialog nested inside this one already moved focus.
      if (e.key !== "Tab" || e.defaultPrevented) return;
      const list = items();
      if (list.length === 0) {
        e.preventDefault();
        return;
      }
      const first = list[0]!;
      const last = list[list.length - 1]!;
      const current = activeIn(box);
      if (e.shiftKey && (current === first || !box.contains(current))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (current === last || !box.contains(current))) {
        e.preventDefault();
        first.focus();
      }
    };
    box.addEventListener("keydown", onKey);
    return () => {
      box.removeEventListener("keydown", onKey);
      try {
        previous?.focus?.();
      } catch {
        // The element may have left the DOM.
      }
    };
  }, [ref, active]);
}
