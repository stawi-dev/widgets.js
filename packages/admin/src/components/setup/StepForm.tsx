import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import { useAdmin } from "../../context.js";
import type { AdminRpc as ManifestRpc, AdminStep } from "../../manifest.js";
import { humanise } from "../../roles.js";
import { toAdminError } from "../../services/errors.js";
import { friendlyError } from "../../services/friendly.js";
import { bindingRequest } from "../../wizards/binding.js";
import { fieldErrorsFrom } from "../../wizards/field-errors.js";
import { parseProbe } from "../../wizards/probe.js";
import { validateField } from "../../wizards/validate.js";
import {
  buildSaveRequest,
  initialValue,
  isSecretSet,
  unwrapData,
  type FieldValue,
  type Values,
} from "../../wizards/values.js";
import { Dialog } from "../Dialog.js";
import { FieldControl } from "./FieldControl.js";

interface StepFormProps {
  step: AdminStep;
  audiencePath: string;
  partitionId: string;
  /** Called after a successful save so the wizard can re-run its check. */
  onSaved: () => void;
}

type Data = Record<string, unknown>;
type Load = "loading" | "error" | "ready";

function valuesFrom(step: AdminStep, data: Data): Values {
  const out: Values = {};
  for (const f of step.fields ?? []) out[f.path] = initialValue(f, data);
  return out;
}

function rpcLabel(rpc: ManifestRpc): string {
  return (
    rpc.label ||
    humanise(
      (rpc.procedure.split("/").pop() ?? "").replace(
        /([a-z])([A-Z])/g,
        "$1_$2",
      ),
    )
  );
}

/** What an action answered: its message, a ProbeResult message, or "Done." */
function actionMessage(res: unknown, fallback: string): string {
  const o = (res ?? {}) as Record<string, unknown>;
  if (typeof o.message === "string" && o.message) return o.message;
  return parseProbe(res).message ?? fallback;
}

/**
 * One wizard step: loads current values (bound to the partition), renders a
 * control per field, validates with the manifest's rules, saves, and runs
 * the step's actions. Secrets are write-only and cleared after each save.
 */
export function StepForm({
  step,
  audiencePath,
  partitionId,
  onSaved,
}: StepFormProps) {
  const { rpc, t } = useAdmin();
  const formId = useId();
  const fields = step.fields ?? [];
  const [load, setLoad] = useState<Load>(step.load ? "loading" : "ready");
  const [data, setData] = useState<Data>({});
  const [values, setValues] = useState<Values>(() => valuesFrom(step, {}));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [confirm, setConfirm] = useState<{
    rpc: ManifestRpc;
    run: () => void;
  } | null>(null);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [actionResult, setActionResult] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const apply = useCallback(
    (next: Data) => {
      setData(next);
      setValues(valuesFrom(step, next));
    },
    [step],
  );

  const reload = useCallback(async () => {
    if (!step.load) return;
    setLoad("loading");
    try {
      const res = await rpc.call(
        audiencePath,
        step.load.procedure,
        bindingRequest(step.load.procedure, partitionId),
      );
      apply(unwrapData(res));
      setConflict(false);
      setErrors({});
      setGeneral(null);
      setLoad("ready");
    } catch {
      setLoad("error");
    }
  }, [rpc, audiencePath, step.load, partitionId, apply]);

  useEffect(() => {
    void reload();
  }, [reload]);

  function change(path: string, v: FieldValue) {
    setValues((cur) => ({ ...cur, [path]: v }));
    setSaved(false);
    setErrors((cur) => {
      if (!cur[path]) return cur;
      const next = { ...cur };
      delete next[path];
      return next;
    });
  }

  /** Runs `run` now, or after a confirmation when the RPC needs re-auth. */
  function guarded(target: ManifestRpc, run: () => void) {
    if (target.reauth) setConfirm({ rpc: target, run });
    else run();
  }

  async function save() {
    if (!step.save) return;
    setSaving(true);
    setGeneral(null);
    try {
      const req = buildSaveRequest({
        procedure: step.save.procedure,
        partitionId,
        data,
        fields,
        values,
      });
      const res = await rpc.call(audiencePath, step.save.procedure, req);
      // Only a `data` object is the saved state; anything else (e.g.
      // `{success: true}`) says nothing about it, so refetch.
      const echoed = (res as { data?: unknown } | null)?.data;
      if (
        typeof echoed === "object" &&
        echoed !== null &&
        !Array.isArray(echoed)
      ) {
        apply(unwrapData(res));
      } else {
        await reload();
      }
      setSaved(true);
      onSaved();
    } catch (err) {
      const e = toAdminError(err);
      if (e.code === "aborted") setConflict(true);
      else if (e.code === "invalid_argument") {
        const placed = fieldErrorsFrom(e, fields);
        setErrors(placed.fields);
        setGeneral(placed.general ?? null);
      } else setGeneral(friendlyError(e, t));
    } finally {
      // A typed secret never outlives the attempt, whether it saved or not.
      setValues((cur) => {
        const out = { ...cur };
        for (const f of fields) if (f.type === "SECRET") out[f.path] = "";
        return out;
      });
      setSaving(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    setSaved(false);
    const found: Record<string, string> = {};
    for (const f of fields) {
      const msg = validateField(f, values[f.path] ?? "", t);
      if (msg) found[f.path] = msg;
    }
    setErrors(found);
    if (Object.keys(found).length > 0) {
      const first = fields.find((f) => found[f.path]);
      if (first) document.getElementById(`${formId}-${first.path}`)?.focus?.();
      return;
    }
    if (step.save) guarded(step.save, () => void save());
  }

  async function runAction(action: ManifestRpc) {
    setActionBusy(action.procedure);
    setActionResult(null);
    try {
      const res = await rpc.call(
        audiencePath,
        action.procedure,
        bindingRequest(action.procedure, partitionId),
      );
      setActionResult({ ok: true, text: actionMessage(res, t("step.done")) });
    } catch (err) {
      setActionResult({ ok: false, text: friendlyError(err, t) });
    } finally {
      setActionBusy(null);
    }
  }

  if (load === "loading") {
    return (
      <div className="adm-skeleton" role="status">
        <span className="adm-sr">{t("step.loading")}</span>
        <span className="adm-skeleton__row" aria-hidden="true" />
        <span className="adm-skeleton__row" aria-hidden="true" />
      </div>
    );
  }
  if (load === "error") {
    return (
      <div role="alert" className="adm-banner adm-banner--error">
        <span>{t("step.loadError")}</span>
        <button type="button" className="adm-btn" onClick={() => void reload()}>
          {t("users.retry")}
        </button>
      </div>
    );
  }

  const actions = step.actions ?? [];
  return (
    <form className="adm-form adm-step-form" noValidate onSubmit={submit}>
      {conflict && (
        <div role="alert" className="adm-banner adm-banner--error">
          <span>{t("step.conflict")}</span>
          <button
            type="button"
            className="adm-btn"
            onClick={() => void reload()}
          >
            {t("step.reload")}
          </button>
        </div>
      )}
      {fields.length === 0 && <p className="adm-hint">{t("step.noFields")}</p>}
      <div className="adm-fields">
        {fields.map((f) => (
          <FieldControl
            key={f.path}
            field={f}
            id={`${formId}-${f.path}`}
            value={values[f.path] ?? ""}
            onChange={(v) => change(f.path, v)}
            error={errors[f.path]}
            secretSet={f.type === "SECRET" ? isSecretSet(f, data) : undefined}
            disabled={saving}
          />
        ))}
      </div>
      {general && (
        <p role="alert" className="adm-error">
          {general}
        </p>
      )}
      <div className="adm-actions adm-step-form__actions">
        {actions.map((a) => (
          <button
            key={a.procedure}
            type="button"
            className="adm-btn"
            disabled={actionBusy !== null}
            onClick={() => guarded(a, () => void runAction(a))}
          >
            {actionBusy === a.procedure ? t("step.running") : rpcLabel(a)}
          </button>
        ))}
        <span className="adm-actions__spacer" />
        <span role="status" className="adm-saved">
          {saved ? t("step.saved") : ""}
        </span>
        {step.save && (
          <button
            type="submit"
            className="adm-btn adm-btn--primary"
            disabled={saving}
          >
            {saving ? t("step.saving") : step.save.label || t("step.save")}
          </button>
        )}
      </div>
      {actionResult && (
        <p
          role="status"
          className={actionResult.ok ? "adm-action-result" : "adm-error"}
        >
          {actionResult.text}
        </p>
      )}
      {confirm && (
        <Dialog
          title={t("reauth.title", { action: rpcLabel(confirm.rpc) })}
          onClose={() => setConfirm(null)}
          size="compact"
        >
          <p>{t("reauth.body")}</p>
          <div className="adm-actions">
            <span className="adm-actions__spacer" />
            <button
              type="button"
              className="adm-btn adm-btn--ghost"
              data-autofocus
              onClick={() => setConfirm(null)}
            >
              {t("common.cancel")}
            </button>
            <button
              type="button"
              className="adm-btn adm-btn--primary"
              onClick={() => {
                const run = confirm.run;
                setConfirm(null);
                run();
              }}
            >
              {t("reauth.continue")}
            </button>
          </div>
        </Dialog>
      )}
    </form>
  );
}
