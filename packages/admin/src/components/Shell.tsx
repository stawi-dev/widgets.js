import type { ReactNode } from "react";
import { useAdmin } from "../context.js";
import type { Caller } from "../caller.js";
import type { Partition } from "../services/tenancy-client.js";
import type { AdminView } from "../types.js";

interface ShellProps {
  caller: Caller;
  partitionId: string;
  partitionName?: string;
  partitions: Partition[] | null;
  partitionsFailed: boolean;
  onPartitionChange: (id: string) => void;
  view: AdminView;
  onViewChange: (v: AdminView) => void;
  children: ReactNode;
}

interface NavItem {
  view: AdminView;
  label: string;
  icon: ReactNode;
}

const PeopleIcon = (
  <svg
    viewBox="0 0 24 24"
    width="18"
    height="18"
    aria-hidden="true"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
  >
    <circle cx="9" cy="8" r="3.2" />
    <path d="M3.5 19c.8-3.2 3-5 5.5-5s4.7 1.8 5.5 5" />
    <path d="M16 5.2a3 3 0 010 5.6M17.5 14.2c1.6.7 2.6 2.4 3 4.8" />
  </svg>
);

const SetupIcon = (
  <svg
    viewBox="0 0 24 24"
    width="18"
    height="18"
    aria-hidden="true"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
  >
    <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
    <circle cx="16" cy="7" r="2" />
    <circle cx="10" cy="17" r="2" />
  </svg>
);

/** Header with the partition (and picker for operators), navigation, content. */
export function Shell(props: ShellProps) {
  const { t } = useAdmin();
  const groups: { label: string; items: NavItem[] }[] = [
    {
      label: t("shell.people"),
      items: [{ view: "users", label: t("shell.users"), icon: PeopleIcon }],
    },
    {
      label: t("shell.setupGroup"),
      items: [{ view: "setup", label: t("shell.setup"), icon: SetupIcon }],
    },
  ];

  return (
    <div className="adm-shell">
      <header className="adm-top">
        <div className="adm-top__id">
          <span className="adm-eyebrow">
            {props.caller.isOperator ? t("shell.operator") : t("shell.title")}
          </span>
          <h2 className="adm-partition">
            {props.partitionName ?? props.partitionId}
          </h2>
          {props.partitionName && (
            <span className="adm-partition__id">{props.partitionId}</span>
          )}
        </div>
        {props.caller.isOperator && (
          <div className="adm-top__picker">
            <label className="adm-label" htmlFor="adm-partition-picker">
              {t("shell.partition")}
            </label>
            <select
              id="adm-partition-picker"
              className="adm-select"
              value={props.partitionId}
              onChange={(e) => props.onPartitionChange(e.target.value)}
            >
              {!(props.partitions ?? []).some(
                (p) => p.id === props.partitionId,
              ) && (
                <option value={props.partitionId}>
                  {props.partitionName ?? props.partitionId}
                </option>
              )}
              {(props.partitions ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name ? `${p.name} (${p.id})` : p.id}
                </option>
              ))}
            </select>
            {props.partitionsFailed && (
              <span className="adm-hint adm-hint--warn">
                {t("shell.partitionsError")}
              </span>
            )}
          </div>
        )}
      </header>

      <div className="adm-body">
        <nav className="adm-nav" aria-label={t("shell.nav")}>
          {groups.map((g) => (
            <div key={g.label} className="adm-nav__group">
              <span className="adm-nav__label" aria-hidden="true">
                {g.label}
              </span>
              <ul>
                {g.items.map((item) => (
                  <li key={item.view}>
                    <a
                      href={`#${item.view}`}
                      className="adm-nav__link"
                      aria-current={
                        props.view === item.view ? "page" : undefined
                      }
                      onClick={(e) => {
                        // The host page owns its URL; never move its hash.
                        e.preventDefault();
                        props.onViewChange(item.view);
                      }}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="adm-main">{props.children}</div>
      </div>
    </div>
  );
}
