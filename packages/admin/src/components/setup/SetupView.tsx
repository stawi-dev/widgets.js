import { useCallback, useEffect, useState } from "react";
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

interface SetupViewProps {
  caller: Caller;
  partitionId: string;
}

type Load = "loading" | "error" | "ready";
const keyOf = (m: AdminManifest, w: AdminWizard) => `${m.service}/${w.id}`;

/**
 * The onboarding checklist: every wizard the caller may use, grouped by
 * service, each with its live check state. Opens a wizard in place.
 */
export function SetupView({ caller, partitionId }: SetupViewProps) {
  const { tenancy, rpc, t } = useAdmin();
  const [load, setLoad] = useState<Load>("loading");
  const [manifests, setManifests] = useState<AdminManifest[]>([]);
  const [outdated, setOutdated] = useState<string[]>([]);
  const [probes, setProbes] = useState<Record<string, ProbeResult>>({});
  const [open, setOpen] = useState<string | null>(null);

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

  const all = manifests.flatMap((m) =>
    (m.wizards ?? []).map((w) => ({ m, w })),
  );
  const current = all.find(({ m, w }) => keyOf(m, w) === open);
  if (current) {
    return (
      <WizardView
        manifest={current.m}
        wizard={current.w}
        partitionId={partitionId}
        probe={probes[keyOf(current.m, current.w)]}
        onBack={() => setOpen(null)}
        onSaved={() => void check(current.m, current.w)}
      />
    );
  }

  const done = all.filter(
    ({ m, w }) => probes[keyOf(m, w)]?.state === "COMPLETE",
  ).length;

  return (
    <section
      className="adm-view"
      aria-labelledby="adm-setup-title"
      aria-busy={load === "loading"}
    >
      <header className="adm-view__head">
        <div>
          <h3 id="adm-setup-title" className="adm-view__title">
            {t("setup.title")}
            {load === "ready" && all.length > 0 && (
              <span className="adm-count">
                {t("setup.progress", { done, total: all.length })}
              </span>
            )}
          </h3>
          <p className="adm-view__lead">{t("setup.lead")}</p>
        </div>
      </header>

      {load === "ready" && all.length > 0 && (
        <div
          className="adm-progress"
          role="progressbar"
          aria-label={t("setup.title")}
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
        <p className="adm-empty">{t("setup.empty")}</p>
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
                        onClick={() => setOpen(key)}
                      >
                        {w.title}
                      </button>
                      <span className="adm-checklist__meta">
                        {n === 1
                          ? t("setup.stepCount.one")
                          : t("setup.stepCount", { n })}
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
