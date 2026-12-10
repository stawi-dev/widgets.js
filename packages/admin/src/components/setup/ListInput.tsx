import { useId, useState } from "react";
import { useAdmin } from "../../context.js";

interface ListInputProps {
  label: string;
  labelId: string;
  value: string[];
  onChange: (next: string[]) => void;
  /** Allowed values: the add control becomes a select. */
  options?: string[];
  reorderable: boolean;
  describedBy?: string;
  invalid?: boolean;
}

/** A list of short values with add, remove and (optionally) reorder. */
export function ListInput(props: ListInputProps) {
  const { t } = useAdmin();
  const addId = useId();
  const [draft, setDraft] = useState("");
  const remaining = props.options?.filter((o) => !props.value.includes(o));

  function add() {
    const v = draft.trim();
    if (!v || props.value.includes(v)) return;
    props.onChange([...props.value, v]);
    setDraft("");
  }

  function move(i: number, by: -1 | 1) {
    const next = [...props.value];
    const j = i + by;
    [next[i], next[j]] = [next[j]!, next[i]!];
    props.onChange(next);
  }

  return (
    <div className="adm-list-input">
      {props.value.length === 0 ? (
        <p className="adm-hint" id={`${addId}-empty`}>
          {t("list.empty")}
        </p>
      ) : (
        <ol className="adm-list-input__items" aria-labelledby={props.labelId}>
          {props.value.map((item, i) => (
            <li key={item} className="adm-list-input__item">
              {props.reorderable && (
                <span className="adm-list-input__n" aria-hidden="true">
                  {i + 1}
                </span>
              )}
              <span className="adm-list-input__text">{item}</span>
              {props.reorderable && (
                <>
                  <button
                    type="button"
                    className="adm-icon-btn adm-icon-btn--sm"
                    aria-label={t("list.moveUp", { item })}
                    disabled={i === 0}
                    onClick={() => move(i, -1)}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      width="16"
                      height="16"
                      aria-hidden="true"
                    >
                      <path
                        d="M6 15l6-6 6 6"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                    </svg>
                  </button>
                  <button
                    type="button"
                    className="adm-icon-btn adm-icon-btn--sm"
                    aria-label={t("list.moveDown", { item })}
                    disabled={i === props.value.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      width="16"
                      height="16"
                      aria-hidden="true"
                    >
                      <path
                        d="M6 9l6 6 6-6"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                    </svg>
                  </button>
                </>
              )}
              <button
                type="button"
                className="adm-icon-btn adm-icon-btn--sm"
                aria-label={t("list.remove", { item })}
                onClick={() =>
                  props.onChange(props.value.filter((v) => v !== item))
                }
              >
                <svg
                  viewBox="0 0 24 24"
                  width="16"
                  height="16"
                  aria-hidden="true"
                >
                  <path
                    d="M6 6l12 12M18 6L6 18"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </li>
          ))}
        </ol>
      )}
      <div className="adm-list-input__add">
        <label htmlFor={addId} className="adm-sr">
          {t("list.addTo", { label: props.label })}
        </label>
        {remaining ? (
          <select
            id={addId}
            className="adm-select"
            value={draft}
            aria-describedby={props.describedBy}
            aria-invalid={props.invalid || undefined}
            onChange={(e) => setDraft(e.target.value)}
          >
            <option value="">{t("field.choose")}</option>
            {remaining.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        ) : (
          <input
            id={addId}
            className="adm-input"
            value={draft}
            aria-describedby={props.describedBy}
            aria-invalid={props.invalid || undefined}
            autoComplete="off"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add();
              }
            }}
          />
        )}
        <button type="button" className="adm-btn" onClick={add}>
          {t("list.add")}
        </button>
      </div>
    </div>
  );
}
