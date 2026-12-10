import { useId } from "react";
import { useAdmin } from "../../context.js";
import { describeRole, humanise } from "../../roles.js";
import type { ServiceNamespace } from "../../services/tenancy-client.js";

interface RoleChecklistProps {
  roles: string[];
  selected: Set<string>;
  onToggle: (role: string) => void;
  namespaces: ServiceNamespace[];
  /** The caller may not grant or revoke `owner`. */
  ownerLocked: boolean;
  error?: string | null;
  disabled?: boolean;
}

/** One checkbox per role, each with a one-line note of its reach. */
export function RoleChecklist(props: RoleChecklistProps) {
  const { t } = useAdmin();
  const id = useId();
  const errorId = `${id}-err`;
  const lockId = `${id}-lock`;

  function reach(role: string): string {
    const n = describeRole(role, props.namespaces).length;
    if (n === 0) return t("roles.services.zero");
    return n === 1 ? t("roles.services.one") : t("roles.services", { n });
  }

  return (
    <fieldset
      className="adm-roles"
      aria-describedby={props.error ? errorId : undefined}
      aria-invalid={props.error ? true : undefined}
    >
      <legend className="adm-label">{t("roles.legend")}</legend>
      <ul className="adm-roles__list">
        {props.roles.map((role) => {
          const boxId = `${id}-${role}`;
          const noteId = `${boxId}-note`;
          const locked = role === "owner" && props.ownerLocked;
          return (
            <li key={role} className="adm-role-option" data-role={role}>
              <input
                type="checkbox"
                id={boxId}
                checked={props.selected.has(role)}
                disabled={locked || props.disabled}
                aria-describedby={locked ? `${noteId} ${lockId}` : noteId}
                onChange={() => props.onToggle(role)}
              />
              <label htmlFor={boxId}>{humanise(role)}</label>
              <span id={noteId} className="adm-role-option__note">
                {reach(role)}
              </span>
            </li>
          );
        })}
      </ul>
      {props.ownerLocked && props.roles.includes("owner") && (
        <p id={lockId} className="adm-hint">
          {t("roles.ownerLocked")}
        </p>
      )}
      {props.error && (
        <p id={errorId} className="adm-field-error">
          {props.error}
        </p>
      )}
    </fieldset>
  );
}

/** Keeps role order stable: catalogue order, then any unknown roles. */
export function orderRoles(selected: Set<string>, catalog: string[]): string[] {
  const known = catalog.filter((r) => selected.has(r));
  const extra = [...selected].filter((r) => !catalog.includes(r)).sort();
  return [...known, ...extra];
}
