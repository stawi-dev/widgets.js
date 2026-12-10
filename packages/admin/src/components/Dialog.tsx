import { useId, useRef, type ReactNode } from "react";
import { useFocusTrap } from "../hooks/use-focus-trap.js";
import { useAdmin } from "../context.js";

interface DialogProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Narrow confirm dialogs use the compact width. */
  size?: "normal" | "compact";
}

/**
 * Modal dialog: focus-trapped, labelled by its title, closed by Escape, the
 * close button or a backdrop tap. A bottom sheet on phones.
 */
export function Dialog({
  title,
  onClose,
  children,
  size = "normal",
}: DialogProps) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const { t } = useAdmin();
  useFocusTrap(ref, true);

  return (
    <div className="adm-backdrop" onClick={onClose}>
      <div
        ref={ref}
        className={`adm-dialog adm-dialog--${size}`}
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
        <header className="adm-dialog__head">
          <h3 id={titleId} className="adm-dialog__title">
            {title}
          </h3>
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
        <div className="adm-dialog__body">{children}</div>
      </div>
    </div>
  );
}
