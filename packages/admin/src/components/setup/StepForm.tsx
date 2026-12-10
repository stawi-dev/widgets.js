import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import { useAdmin } from "../../context.js";
import type { AdminRpc as ManifestRpc, AdminStep } from "../../manifest.js";
import { humanise } from "../../roles.js";
import { toAdminError } from "../../services/errors.js";
import { isFreshLoginCancelled } from "../../services/fresh-login.js";
import {
  useFreshLogin,
  useFreshLoginGate,
} from "../../hooks/use-fresh-login.js";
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

function isTyped(v: FieldValue | undefined): boolean {
  return typeof v === "string" && v.trim() !== "";
}

/** "Go live" → "go live", for the sign-in prompt's title. */
function asPhrase(label: string): string {
  return label.charAt(0).toLowerCase() + label.slice(1);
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
/** True when the step holds a secret or a save or action marked `reauth`. */
export function isSensitiveStep(step: AdminStep): boolean {
  return (
    (step.fields ?? []).some((f) => f.type === "SECRET") ||
    step.save?.reauth === true ||
    (step.actions ?? []).some((a) => a.reauth === true)
  );
}

/**
 * A sensitive step asks for a fresh sign-in before it loads or shows its
 * form, so the redirect sign-in never discards typed values.
 */
export function StepForm(props: StepFormProps) {
  const { t } = useAdmin();
  const gate = useFreshLoginGate(isSensitiveStep(props.step));
  if (gate.state === "prompt") return <>{gate.prompt}</>;
  if (gate.state === "checking") {
    return (
      <div className="adm-skeleton" role="status">
        <span className="adm-sr">{t("step.loading")}</span>
        <span className="adm-skeleton__row" aria-hidden="true" />
      </div>
    );
  }
  return <StepFormBody {...props} />;
}

function StepFormBody({
  step,
  audiencePath,
  partitionId,
  onSaved,
}: StepFormProps) {
  const { rpc, t } = useAdmin();
  const fresh = useFreshLogin();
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

  /**
   * Calls `target`, signing in again first when it is marked `reauth`, or
   * when it is the save and carries a typed secret.
   */
  function send(target: ManifestRpc, body: unknown) {
    const carriesSecret =
      target === step.save &&
      fields.some((f) => f.type === "SECRET" && isTyped(values[f.path]));
    return fresh.run(
      asPhrase(rpcLabel(target)),
      () => rpc.call(audiencePath, target.procedure, body),
      { sensitive: target.reauth === true || carriesSecret },
    );
  }

  async function save() {
    const target = step.save;
    if (!target) return;
    setSaving(true);
    setGeneral(null);
    try {
      const req = buildSaveRequest({
        procedure: target.procedure,
        partitionId,
        data,
        fields,
        values,
      });
      const res = await send(target, req);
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
      if (isFreshLoginCancelled(err)) return;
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
    void save();
  }

  async function runAction(action: ManifestRpc) {
    setActionBusy(action.procedure);
    setActionResult(null);
    try {
      const res = await send(
        action,
        bindingRequest(action.procedure, partitionId),
      );
      setActionResult({ ok: true, text: actionMessage(res, t("step.done")) });
    } catch (err) {
      if (isFreshLoginCancelled(err)) return;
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
      {fresh.prompt}
      <div className="adm-actions adm-step-form__actions">
        {actions.map((a) => (
          <button
            key={a.procedure}
            type="button"
            className="adm-btn"
            disabled={actionBusy !== null}
            onClick={() => void runAction(a)}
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
    </form>
  );
}
