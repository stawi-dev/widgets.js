import { useCallback, useEffect, useState } from "react";
import { useAdmin } from "../../context.js";
import type { Caller } from "../../caller.js";
import { OWNER_ROLE, humanise } from "../../roles.js";
import type {
  Access,
  ServiceNamespace,
} from "../../services/tenancy-client.js";
import type { ProfileSummary } from "../../services/profile-resolver.js";
import { InviteDialog } from "./InviteDialog.js";
import { RolesDialog } from "./RolesDialog.js";
import { RemoveDialog } from "./RemoveDialog.js";
import { RoleGuide } from "./RoleGuide.js";

const PAGE_SIZE = 25;

interface UsersViewProps {
  caller: Caller;
  partitionId: string;
  namespaces: ServiceNamespace[];
  roles: string[];
}

type Load = { kind: "loading" } | { kind: "error" } | { kind: "ready" };

type Open =
  | { kind: "invite" }
  | { kind: "roles"; access: Access }
  | { kind: "remove"; access: Access }
  | null;

function displayName(a: Access, p?: ProfileSummary): string {
  return p?.name ?? p?.email ?? p?.phone ?? a.profileId;
}

function initials(name: string): string {
  const parts = name
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .trim()
    .split(/\s+/);
  const letters =
    (parts[0]?.[0] ?? "") +
    (parts.length > 1 ? parts[parts.length - 1]![0] : "");
  return (letters || "?").toUpperCase();
}

/**
 * Members of one partition: who they are, their roles, and controls to
 * invite, change roles and remove access.
 */
export function UsersView({
  caller,
  partitionId,
  namespaces,
  roles,
}: UsersViewProps) {
  const { tenancy, profiles, t } = useAdmin();
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [members, setMembers] = useState<Access[]>([]);
  const [people, setPeople] = useState<Map<string, ProfileSummary>>(new Map());
  const [shown, setShown] = useState(PAGE_SIZE);
  const [open, setOpen] = useState<Open>(null);

  const refresh = useCallback(async () => {
    try {
      const list = await tenancy.listAccess(partitionId);
      setMembers(list);
      setLoad({ kind: "ready" });
      const resolved = await profiles.resolve(list.map((a) => a.profileId));
      setPeople((prev) => new Map([...prev, ...resolved]));
    } catch {
      setLoad({ kind: "error" });
    }
  }, [tenancy, profiles, partitionId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const own = members.find((m) => m.profileId === caller.profileId);
  const canManageOwner =
    caller.isOperator ||
    Boolean(own?.roles.includes("owner")) ||
    (caller.partitionId === partitionId && caller.roles.includes("owner"));

  const nameOf = (a: Access) => displayName(a, people.get(a.profileId));
  const visible = members.slice(0, shown);

  return (
    <section
      className="adm-view"
      aria-labelledby="adm-users-title"
      aria-busy={load.kind === "loading"}
    >
      <header className="adm-view__head">
        <div>
          <h3 id="adm-users-title" className="adm-view__title">
            {t("users.title")}
            {load.kind === "ready" && members.length > 0 && (
              <span className="adm-count">
                {members.length === 1
                  ? t("users.count.one")
                  : t("users.count", { n: members.length })}
              </span>
            )}
          </h3>
          <p className="adm-view__lead">{t("users.lead")}</p>
        </div>
        <button
          type="button"
          className="adm-btn adm-btn--primary"
          onClick={() => setOpen({ kind: "invite" })}
        >
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
            <path
              d="M12 5v14M5 12h14"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </svg>
          {t("users.invite")}
        </button>
      </header>

      {load.kind === "loading" && (
        <div className="adm-skeleton" role="status">
          <span className="adm-sr">{t("users.loading")}</span>
          <span className="adm-skeleton__row" aria-hidden="true" />
          <span className="adm-skeleton__row" aria-hidden="true" />
          <span className="adm-skeleton__row" aria-hidden="true" />
        </div>
      )}

      {load.kind === "error" && (
        <div role="alert" className="adm-banner adm-banner--error">
          <span>{t("users.loadError")}</span>
          <button
            type="button"
            className="adm-btn"
            onClick={() => {
              setLoad({ kind: "loading" });
              void refresh();
            }}
          >
            {t("users.retry")}
          </button>
        </div>
      )}

      {load.kind === "ready" && members.length === 0 && (
        <p className="adm-empty">{t("users.empty")}</p>
      )}

      {load.kind === "ready" && members.length > 0 && (
        <>
          <table className="adm-table" role="table">
            <thead role="rowgroup">
              <tr role="row">
                <th scope="col" role="columnheader">
                  {t("users.col.person")}
                </th>
                <th scope="col" role="columnheader">
                  {t("users.col.roles")}
                </th>
                <th scope="col" role="columnheader">
                  <span className="adm-sr">{t("users.col.actions")}</span>
                </th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {visible.map((a) => {
                const p = people.get(a.profileId);
                const name = nameOf(a);
                const contact = p?.name ? (p.email ?? p.phone) : undefined;
                const isYou = a.profileId === caller.profileId;
                return (
                  <tr key={a.id} role="row">
                    <td role="cell">
                      <div className="adm-person">
                        <span className="adm-avatar" aria-hidden="true">
                          {initials(name)}
                        </span>
                        <span className="adm-person__text">
                          <span className="adm-person__name">
                            <span>{name}</span>
                            {isYou && (
                              <span className="adm-tag">{t("users.you")}</span>
                            )}
                            {a.state && a.state !== "ACTIVE" && (
                              <span className="adm-tag adm-tag--muted">
                                {t("users.state.inactive")}
                              </span>
                            )}
                          </span>
                          {contact && (
                            <span className="adm-person__contact">
                              {contact}
                            </span>
                          )}
                        </span>
                      </div>
                    </td>
                    <td role="cell">
                      {a.roles.length === 0 ? (
                        <span className="adm-hint">{t("users.noRoles")}</span>
                      ) : (
                        <ul
                          className="adm-chips"
                          aria-label={t("users.col.roles")}
                        >
                          {a.roles.map((r) => (
                            <li key={r} className="adm-chip" data-role={r}>
                              <span className="adm-dot" aria-hidden="true" />
                              {humanise(r)}
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                    <td role="cell">
                      <div className="adm-row-actions">
                        <button
                          type="button"
                          className="adm-btn adm-btn--ghost adm-btn--sm"
                          aria-label={t("users.changeRolesFor", { name })}
                          onClick={() => setOpen({ kind: "roles", access: a })}
                        >
                          {t("users.changeRoles")}
                        </button>
                        <button
                          type="button"
                          className="adm-btn adm-btn--ghost adm-btn--sm adm-btn--danger-text"
                          aria-label={t("users.removeFor", { name })}
                          onClick={() => setOpen({ kind: "remove", access: a })}
                        >
                          {t("users.remove")}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {members.length > shown && (
            <button
              type="button"
              className="adm-btn adm-more"
              onClick={() => setShown((n) => n + PAGE_SIZE)}
            >
              {t("users.showMore", { n: members.length - shown })}
            </button>
          )}
        </>
      )}

      <RoleGuide roles={roles} namespaces={namespaces} />

      {open?.kind === "invite" && (
        <InviteDialog
          partitionId={partitionId}
          roles={roles}
          namespaces={namespaces}
          ownerLocked={!canManageOwner}
          onInvited={() => void refresh()}
          onClose={() => setOpen(null)}
        />
      )}
      {open?.kind === "roles" && (
        <RolesDialog
          access={open.access}
          name={nameOf(open.access)}
          roles={roles}
          namespaces={namespaces}
          ownerLocked={!canManageOwner}
          onSaved={(updated) => {
            setMembers((list) =>
              list.map((m) => (m.id === updated.id ? updated : m)),
            );
            setOpen(null);
          }}
          onClose={() => setOpen(null)}
        />
      )}
      {open?.kind === "remove" && (
        <RemoveDialog
          accessId={open.access.id}
          name={nameOf(open.access)}
          owner={open.access.roles.includes(OWNER_ROLE)}
          onRemoved={(id) => {
            setMembers((list) => list.filter((m) => m.id !== id));
            setOpen(null);
          }}
          onClose={() => setOpen(null)}
        />
      )}
    </section>
  );
}
