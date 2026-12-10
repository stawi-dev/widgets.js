import { useEffect, useRef, type ReactNode } from "react";
import { useAdmin } from "../context.js";
import type { Caller } from "../caller.js";
import { roleCatalog } from "../roles.js";
import type {
  Partition,
  ServiceNamespace,
} from "../services/tenancy-client.js";
import type { AdminManifest, AdminWizard } from "../manifest.js";
import { UsersView } from "../components/users/UsersView.js";
import {
  SetupList,
  useSetup,
  type SetupState,
} from "../components/setup/SetupView.js";
import { SECTIONS, sectionOf, type AdminSection } from "./sections.js";

interface SettingsPanelProps {
  caller: Caller;
  partitionId: string;
  partitionName?: string;
  partitions: Partition[] | null;
  partitionsFailed: boolean;
  onPartitionChange: (id: string) => void;
  namespaces: ServiceNamespace[];
  section: AdminSection | null;
  onSectionChange: (s: AdminSection | null) => void;
}

/** Roles that see every section, configured or not. */
const MANAGER_ROLES = ["owner", "admin"];

const icon = (d: string) => (
  <svg
    viewBox="0 0 24 24"
    width="18"
    height="18"
    aria-hidden="true"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d={d} />
  </svg>
);

const ICONS: Record<AdminSection, ReactNode> = {
  general: icon("M4 20V9l8-5 8 5v11M9 20v-6h6v6"),
  members: icon(
    "M9 11a3 3 0 100-6 3 3 0 000 6zM3.5 19c.8-3.2 3-5 5.5-5s4.7 1.8 5.5 5M16 5.2a3 3 0 010 5.6M17.5 14.2c1.6.7 2.6 2.4 3 4.8",
  ),
  authentication: icon("M7 11V8a5 5 0 0110 0v3M5 11h14v9H5zM12 15v2"),
  payments: icon("M3 7h18v11H3zM3 11h18M7 15h3"),
  notifications: icon("M6 16V11a6 6 0 0112 0v5l1.5 2h-15zM10 20.5a2 2 0 004 0"),
  other: icon("M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4"),
};

/**
 * Settings sections for one partition: a nav on the left and the chosen
 * section on the right. On phones the nav is a list that drills into a
 * section, with a back button.
 */
export function SettingsPanel(props: SettingsPanelProps) {
  const { t } = useAdmin();
  const { caller } = props;
  return (
    <div className="adm-panel__body">
      <div className="adm-panel__id">
        <span className="adm-eyebrow">
          {caller.isOperator ? t("shell.operator") : t("shell.partition")}
        </span>
        <p className="adm-panel__partition">
          {props.partitionName ?? props.partitionId}
        </p>
        {caller.isOperator && (
          <div className="adm-top__picker">
            <label className="adm-sr" htmlFor="adm-panel-partition">
              {t("shell.partition")}
            </label>
            <select
              id="adm-panel-partition"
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
      </div>
      {props.partitionId ? (
        <Sections key={props.partitionId} {...props} />
      ) : (
        <div className="adm-loading" role="status">
          {t("users.loading")}
        </div>
      )}
    </div>
  );
}

function Sections({
  caller,
  partitionId,
  namespaces,
  section,
  onSectionChange,
}: SettingsPanelProps) {
  const { t } = useAdmin();
  const setup = useSetup(caller, partitionId);
  const visible = visibleSections(caller, setup);
  const open = section && visible.includes(section) ? section : null;
  const active = open ?? visible[0] ?? "members";
  const inSection = (s: AdminSection) => (m: AdminManifest, w: AdminWizard) =>
    sectionOf(m, w) === s;
  const label = (s: AdminSection) => t(`panel.section.${s}`);
  const main = useRef<HTMLDivElement>(null);
  const nav = useRef<HTMLElement>(null);
  const first = useRef(true);
  const last = useRef<AdminSection | null>(open);

  // A drill-in hides the button that had focus, and going back hides the
  // back button: move focus to the pane that is now showing.
  useEffect(() => {
    const from = last.current;
    last.current = open;
    if (first.current) {
      first.current = false;
      return;
    }
    const pane = open ? main.current : nav.current;
    const root = pane?.getRootNode() as Document | ShadowRoot | undefined;
    const active = root?.activeElement as HTMLElement | null | undefined;
    if (!pane || (active && active.offsetParent !== null)) return;
    if (open) pane.focus();
    else
      pane
        .querySelector<HTMLElement>(`[data-section="${from ?? active}"]`)
        ?.focus();
  }, [open]);

  return (
    <div className="adm-panel__split" data-drill={open ? "section" : "list"}>
      <nav ref={nav} className="adm-panel__nav" aria-label={t("panel.nav")}>
        <ul>
          {visible.map((s) => (
            <li key={s}>
              <button
                type="button"
                className="adm-panel__link"
                data-section={s}
                aria-current={s === active ? "page" : undefined}
                onClick={() => onSectionChange(s)}
              >
                {ICONS[s]}
                <span>{label(s)}</span>
                <svg
                  className="adm-panel__chev"
                  viewBox="0 0 24 24"
                  width="16"
                  height="16"
                  aria-hidden="true"
                >
                  <path
                    d="M9 6l6 6-6 6"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <div ref={main} className="adm-panel__main" tabIndex={-1}>
        <button
          type="button"
          className="adm-back adm-panel__back"
          onClick={() => onSectionChange(null)}
        >
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
            <path
              d="M15 6l-6 6 6 6"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
          {t("panel.back")}
        </button>
        {active === "members" ? (
          <>
            <UsersView
              caller={caller}
              partitionId={partitionId}
              namespaces={namespaces}
              roles={roleCatalog(namespaces)}
            />
            {countIn(setup, "members") > 0 && (
              <SetupList
                setup={setup}
                partitionId={partitionId}
                title={t("panel.membersMore")}
                empty={t("panel.empty")}
                only={inSection("members")}
              />
            )}
          </>
        ) : (
          <SetupList
            key={active}
            setup={setup}
            partitionId={partitionId}
            title={label(active)}
            lead={t(`panel.lead.${active}`)}
            empty={t("panel.empty")}
            only={inSection(active)}
            showOutdated={active === "other"}
          />
        )}
      </div>
    </div>
  );
}

function countIn(setup: SetupState, s: AdminSection): number {
  let n = 0;
  for (const m of setup.manifests)
    for (const w of m.wizards ?? []) if (sectionOf(m, w) === s) n++;
  return n;
}

/**
 * Owners, admins and platform operators see every section, empty ones
 * included. Anyone else keeps what the console showed them before: people,
 * plus the sections holding wizards the server let them use.
 */
export function visibleSections(
  caller: Caller,
  setup: SetupState,
): AdminSection[] {
  const manager =
    caller.isOperator || caller.roles.some((r) => MANAGER_ROLES.includes(r));
  if (manager) return [...SECTIONS];
  return SECTIONS.filter(
    (s) =>
      s === "members" ||
      countIn(setup, s) > 0 ||
      (s === "other" && setup.outdated.length > 0),
  );
}
