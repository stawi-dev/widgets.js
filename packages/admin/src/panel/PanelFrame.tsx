import { useEffect, useId, useRef, type ReactNode } from "react";
import { useFocusTrap } from "../hooks/use-focus-trap.js";
import { useAdmin } from "../context.js";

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
  useFocusTrap(ref, true);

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
    <div className="adm-backdrop adm-backdrop--panel" onClick={onClose}>
      <div
        ref={ref}
        className="adm-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            onClose();
          }
        }}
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
        <div className="adm-panel__frame">{children}</div>
      </div>
    </div>
  );
}
