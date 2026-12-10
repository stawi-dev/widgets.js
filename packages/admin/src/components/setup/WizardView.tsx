import { useState } from "react";
import { useAdmin } from "../../context.js";
import type {
  AdminManifest,
  AdminWizard,
  ProbeResult,
} from "../../manifest.js";
import { ProbeBadge } from "./ProbeBadge.js";
import { StepForm } from "./StepForm.js";

interface WizardViewProps {
  manifest: AdminManifest;
  wizard: AdminWizard;
  partitionId: string;
  probe?: ProbeResult;
  onBack: () => void;
  onSaved: () => void;
}

/** A wizard: its check state, a stepper, and the active step's form. */
export function WizardView({
  manifest,
  wizard,
  partitionId,
  probe,
  onBack,
  onSaved,
}: WizardViewProps) {
  const { t } = useAdmin();
  const steps = wizard.steps ?? [];
  const [active, setActive] = useState(0);
  const step = steps[active];
  const headId = `adm-wizard-${wizard.id}`;

  return (
    <section className="adm-view adm-wizard" aria-labelledby={headId}>
      <button type="button" className="adm-back" onClick={onBack}>
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
          <path
            d="M15 6l-6 6 6 6"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
        {t("setup.back")}
      </button>
      <header className="adm-view__head">
        <div>
          <h3 id={headId} className="adm-view__title">
            {wizard.title}
          </h3>
          {probe?.message && <p className="adm-view__lead">{probe.message}</p>}
        </div>
        {wizard.check && <ProbeBadge probe={probe} />}
      </header>

      {steps.length > 0 && (
        <ol className="adm-stepper" aria-label={t("setup.steps")}>
          {steps.map((s, i) => (
            <li key={s.id}>
              <button
                type="button"
                className="adm-stepper__btn"
                aria-current={i === active ? "step" : undefined}
                onClick={() => setActive(i)}
              >
                <span className="adm-stepper__n" aria-hidden="true">
                  {i + 1}
                </span>
                {s.title}
              </button>
            </li>
          ))}
        </ol>
      )}

      {step ? (
        <div className="adm-step" role="region" aria-label={step.title}>
          <h4 className="adm-step__title">{step.title}</h4>
          <StepForm
            key={step.id}
            step={step}
            audiencePath={manifest.audiencePath}
            partitionId={partitionId}
            onSaved={onSaved}
          />
        </div>
      ) : (
        <p className="adm-empty">{t("step.noFields")}</p>
      )}
    </section>
  );
}
