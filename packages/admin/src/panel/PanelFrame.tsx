import { useEffect, useId, useMemo, useRef, type ReactNode } from "react";
import { useFocusTrap } from "../hooks/use-focus-trap.js";
import { useAdmin } from "../context.js";
import {
  ignoreEscape,
  PanelEscapeContext,
  type EscapeHandler,
} from "./escape.js";

interface PanelFrameProps {
  onClose: () => void;
  children: ReactNode;
}

/**
 * The floating settings dialog: modal and focus-trapped, labelled by its
 * heading, closed by Escape, the backdrop or the close button. Focus goes
 * back to the opener when it closes. Full screen on phones.
 */
export function PanelFrame({ onClose, children }: PanelFrameProps) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const { t } = useAdmin();
  const close = useRef(onClose);
  close.current = onClose;
  const downOnBackdrop = useRef(false);
  const handlers = useRef<EscapeHandler[]>([]);
  const escape = useMemo(
    () => ({
      push(h: EscapeHandler) {
        handlers.current.push(h);
        return () => {
          handlers.current = handlers.current.filter((x) => x !== h);
        };
      },
    }),
    [],
  );
  useFocusTrap(ref, true);

  // Keys are heard on the document, not the dialog: hiding or removing the
  // focused element (a phone drill-in, opening a wizard) drops focus to the
  // page, and Escape and Tab must still work then.
  //
  // Escape inside the panel: a dialog inside it (Dialog.tsx) and a
  // cancellable FreshLoginPrompt (#20) stop their own Escape before it gets
  // here. Anything else that must keep Escape, such as a prompt with no
  // Cancel, marks itself `data-no-escape`. Then an open wizard takes it
  // (back to its list), and only then does the panel close.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const box = ref.current;
      if (!box || e.defaultPrevented) return;
      if (e.key === "Escape") {
        if (ignoreEscape(e, box)) return;
        e.stopPropagation();
        const top = handlers.current[handlers.current.length - 1];
        if (!top?.()) close.current();
        return;
      }
      if (e.key !== "Tab") return;
      const root = box.getRootNode() as Document | ShadowRoot;
      const active = root.activeElement;
      if (active && box.contains(active)) return;
      e.preventDefault();
      box.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // The host page must not scroll behind the dialog.
  useEffect(() => {
    const body = document.body;
    const before = body.style.overflow;
    body.style.overflow = "hidden";
    return () => {
      body.style.overflow = before;
    };
  }, []);

  return (
    <div
      className="adm-backdrop adm-backdrop--panel"
      // Only a press that starts and ends on the backdrop closes: a text
      // selection dragged out of the panel must not lose unsaved input.
      onMouseDown={(e) => {
        downOnBackdrop.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (downOnBackdrop.current && e.target === e.currentTarget) onClose();
        downOnBackdrop.current = false;
      }}
    >
      <div
        ref={ref}
        className="adm-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header className="adm-panel__head">
          <h2
            id={titleId}
            className="adm-panel__title"
            tabIndex={-1}
            data-autofocus
          >
            {t("panel.title")}
          </h2>
          <button
            type="button"
            className="adm-icon-btn"
            aria-label={t("common.close")}
            onClick={onClose}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path
                d="M6 6l12 12M18 6L6 18"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </header>
        <div className="adm-panel__frame">
          <PanelEscapeContext.Provider value={escape}>
            {children}
          </PanelEscapeContext.Provider>
        </div>
      </div>
    </div>
  );
}
