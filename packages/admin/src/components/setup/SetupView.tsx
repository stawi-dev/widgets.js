import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useAdmin } from "../../context.js";
import type { Caller } from "../../caller.js";
import type {
  AdminManifest,
  AdminWizard,
  ProbeResult,
} from "../../manifest.js";
import { serviceLabel } from "../../roles.js";
import { friendlyError } from "../../services/friendly.js";
import { bindingRequest } from "../../wizards/binding.js";
import { parseManifests } from "../../wizards/manifests.js";
import { parseProbe } from "../../wizards/probe.js";
import { ProbeBadge } from "./ProbeBadge.js";
import { WizardView } from "./WizardView.js";
import { Dialog } from "../Dialog.js";
import { useInPanel, usePanelEscape } from "../../panel/escape.js";

interface SetupViewProps {
  caller: Caller;
  partitionId: string;
}

type Load = "loading" | "error" | "ready";
const keyOf = (m: AdminManifest, w: AdminWizard) => `${m.service}/${w.id}`;

/** The caller's admin manifests and each wizard's live check state. */
export interface SetupState {
  load: Load;
  manifests: AdminManifest[];
  /** Services whose manifest needs a newer admin build. */
  outdated: string[];
  probes: Record<string, ProbeResult>;
  check: (m: AdminManifest, w: AdminWizard) => Promise<void>;
  refresh: () => Promise<void>;
}

/** Loads the manifests for a partition and runs every wizard's check. */
export function useSetup(caller: Caller, partitionId: string): SetupState {
  const { tenancy, rpc, t } = useAdmin();
  const [load, setLoad] = useState<Load>("loading");
  const [manifests, setManifests] = useState<AdminManifest[]>([]);
  const [outdated, setOutdated] = useState<string[]>([]);
  const [probes, setProbes] = useState<Record<string, ProbeResult>>({});

  const check = useCallback(
    async (m: AdminManifest, w: AdminWizard) => {
      if (!w.check) return;
      const key = keyOf(m, w);
      let result: ProbeResult;
      try {
        const res = await rpc.call(
          m.audiencePath,
          w.check.procedure,
          bindingRequest(w.check.procedure, partitionId),
        );
        result = parseProbe(res);
      } catch (err) {
        result = { state: "ERROR", message: friendlyError(err, t) };
      }
      setProbes((cur) => ({ ...cur, [key]: result }));
    },
    [rpc, partitionId, t],
  );

  const refresh = useCallback(async () => {
    setLoad("loading");
    try {
      const raw = await tenancy.listAdminManifests(partitionId);
      const parsed = parseManifests(raw, { isOperator: caller.isOperator });
      setManifests(parsed.manifests);
      setOutdated(parsed.outdated);
      setLoad("ready");
      for (const m of parsed.manifests)
        for (const w of m.wizards ?? []) void check(m, w);
    } catch {
      setLoad("error");
    }
  }, [tenancy, partitionId, caller.isOperator, check]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { load, manifests, outdated, probes, check, refresh };
}

/**
 * The onboarding checklist: every wizard the caller may use, grouped by
 * service, each with its live check state. Opens a wizard in place.
 */
export function SetupView({ caller, partitionId }: SetupViewProps) {
  const { t } = useAdmin();
  const setup = useSetup(caller, partitionId);
  return (
    <SetupList
      setup={setup}
      partitionId={partitionId}
      title={t("setup.title")}
      lead={t("setup.lead")}
      empty={t("setup.empty")}
      showOutdated
    />
  );
}

interface SetupListProps {
  setup: SetupState;
  partitionId: string;
  title: string;
  lead?: string;
  /** Shown when no wizard is left after `only`. */
  empty: string;
  /** Keeps only the wizards this returns true for. */
  only?: (m: AdminManifest, w: AdminWizard) => boolean;
  /** Lists services whose manifest needs a newer admin build. */
  showOutdated?: boolean;
}

/** A checklist of wizards from `setup`; opens one in place. */
export function SetupList({
  setup,
  partitionId,
  title,
  lead,
  empty,
  only,
  showOutdated = false,
}: SetupListProps) {
  const { t } = useAdmin();
  const { load, probes, check, refresh } = setup;
  const outdated = showOutdated ? setup.outdated : [];
  const [open, setOpen] = useState<string | null>(null);
  const titleId = useId();
  // Only a panel section filters; the inline list shows what it always did.
  const manifests = only
    ? setup.manifests
        .map((m) => ({
          ...m,
          wizards: (m.wizards ?? []).filter((w) => only(m, w)),
        }))
        .filter((m) => m.wizards.length > 0)
    : setup.manifests;

  const all = manifests.flatMap((m) =>
    (m.wizards ?? []).map((w) => ({ m, w })),
  );
  const current = all.find(({ m, w }) => keyOf(m, w) === open);

  // In the panel, Escape in a wizard goes back to the list, after asking
  // when something typed would be lost. Typing marks the wizard dirty; a
  // save or a step change (which already reloads the form) clears it.
  const inPanel = useInPanel();
  const dirty = useRef(false);
  const [confirmBack, setConfirmBack] = useState(false);
  const back = useCallback(() => {
    dirty.current = false;
    setConfirmBack(false);
    setOpen(null);
  }, []);
  // Escape and the Back button both ask first in the panel; inline, Back
  // leaves as it always did.
  const requestBack = () => {
    if (inPanel && dirty.current) setConfirmBack(true);
    else back();
  };
  usePanelEscape(!!current, () => {
    requestBack();
    return true;
  });

  // Back on the list, focus the wizard that was open.
  const lastOpen = useRef<string | null>(null);
  const listRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const was = lastOpen.current;
    lastOpen.current = open;
    if (!inPanel || open || !was) return;
    const buttons =
      listRef.current?.querySelectorAll<HTMLElement>("[data-wizard]");
    [...(buttons ?? [])].find((b) => b.dataset.wizard === was)?.focus();
  }, [open, inPanel]);

  if (current) {
    return (
      <div
        className="adm-wizard-host"
        onInput={() => (dirty.current = true)}
        onChange={() => (dirty.current = true)}
        onClickCapture={(e) => {
          // Moving to another step reloads the form; the current one doesn't.
          const step = (e.target as Element).closest?.(".adm-stepper__btn");
          if (step && step.getAttribute("aria-current") !== "step")
            dirty.current = false;
        }}
      >
        <WizardView
          manifest={current.m}
          wizard={current.w}
          partitionId={partitionId}
          probe={probes[keyOf(current.m, current.w)]}
          onBack={requestBack}
          onSaved={() => {
            dirty.current = false;
            void check(current.m, current.w);
          }}
        />
        {confirmBack && (
          <Dialog
            title={t("panel.discard.title")}
            size="compact"
            onClose={() => setConfirmBack(false)}
          >
            <p>{t("panel.discard.body")}</p>
            <div className="adm-actions">
              <span className="adm-actions__spacer" />
              <button
                type="button"
                className="adm-btn adm-btn--ghost"
                data-autofocus
                onClick={() => setConfirmBack(false)}
              >
                {t("panel.discard.keep")}
              </button>
              <button
                type="button"
                className="adm-btn adm-btn--danger"
                onClick={back}
              >
                {t("panel.discard.confirm")}
              </button>
            </div>
          </Dialog>
        )}
      </div>
    );
  }

  const done = all.filter(
    ({ m, w }) => probes[keyOf(m, w)]?.state === "COMPLETE",
  ).length;

  return (
    <section
      ref={listRef}
      className="adm-view"
      aria-labelledby={titleId}
      aria-busy={load === "loading"}
    >
      <header className="adm-view__head">
        <div>
          <h3 id={titleId} className="adm-view__title">
            {title}
            {load === "ready" && all.length > 0 && (
              <span className="adm-count">
                {t("setup.progress", { done, total: all.length })}
              </span>
            )}
          </h3>
          {lead && <p className="adm-view__lead">{lead}</p>}
        </div>
      </header>

      {load === "ready" && all.length > 0 && (
        <div
          className="adm-progress"
          role="progressbar"
          aria-label={title}
          aria-valuemin={0}
          aria-valuemax={all.length}
          aria-valuenow={done}
        >
          <span style={{ width: `${(done / all.length) * 100}%` }} />
        </div>
      )}

      {outdated.map((service) => (
        <p key={service} className="adm-banner">
          {t("setup.outdated", { service: serviceLabel(service) })}
        </p>
      ))}

      {load === "loading" && (
        <div className="adm-skeleton" role="status">
          <span className="adm-sr">{t("step.loading")}</span>
          <span className="adm-skeleton__row" aria-hidden="true" />
          <span className="adm-skeleton__row" aria-hidden="true" />
        </div>
      )}
      {load === "error" && (
        <div role="alert" className="adm-banner adm-banner--error">
          <span>{t("setup.loadError")}</span>
          <button
            type="button"
            className="adm-btn"
            onClick={() => void refresh()}
          >
            {t("users.retry")}
          </button>
        </div>
      )}
      {load === "ready" && all.length === 0 && outdated.length === 0 && (
        <p className="adm-empty">{empty}</p>
      )}

      {load === "ready" &&
        manifests.map((m) => (
          <section
            key={m.service}
            className="adm-checklist"
            aria-labelledby={`adm-svc-${m.service}`}
          >
            <h4 id={`adm-svc-${m.service}`} className="adm-checklist__service">
              {serviceLabel(m.service)}
            </h4>
            <ul className="adm-checklist__items">
              {(m.wizards ?? []).map((w) => {
                const key = keyOf(m, w);
                const probe = probes[key];
                const badgeId = `adm-badge-${key.replace(/[^\w-]/g, "-")}`;
                const msgId = `${badgeId}-msg`;
                const n = w.steps?.length ?? 0;
                return (
                  <li
                    key={key}
                    className="adm-checklist__item"
                    data-state={probe?.state}
                  >
                    <span className="adm-checklist__mark" aria-hidden="true" />
                    <div className="adm-checklist__text">
                      <button
                        type="button"
                        className="adm-checklist__open"
                        aria-describedby={
                          w.check
                            ? [badgeId, probe?.message ? msgId : ""]
                                .filter(Boolean)
                                .join(" ")
                            : undefined
                        }
                        data-wizard={key}
                        onClick={() => setOpen(key)}
                      >
                        {w.title}
                      </button>
                      <span className="adm-checklist__meta">
                        {n === 1
                          ? t("setup.stepCount.one")
                          : n > 1 && t("setup.stepCount", { n })}
                        {w.scope === "PLATFORM" && (
                          <span className="adm-tag">{t("setup.platform")}</span>
                        )}
                      </span>
                      {probe?.message && (
                        <span id={msgId} className="adm-checklist__msg">
                          {probe.message}
                        </span>
                      )}
                    </div>
                    {w.check && <ProbeBadge id={badgeId} probe={probe} />}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
    </section>
  );
}
