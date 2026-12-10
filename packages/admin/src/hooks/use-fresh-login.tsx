import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAdmin } from "../context.js";
import { adminError } from "../services/errors.js";
import {
  CANCELLED,
  FRESH_LOGIN_MAX_AGE,
  hasFreshLogin,
  runWithFreshLogin,
} from "../services/fresh-login.js";
import { friendlyError } from "../services/friendly.js";

interface Pending {
  action: string;
  agree: () => void;
  decline: () => void;
}

export interface FreshLogin {
  /**
   * Runs `call` under the fresh-login rule (see `runWithFreshLogin`),
   * asking the user with `prompt` before signing in again. `action` is a
   * lower-case phrase for the prompt title ("go live"). Rejects with an
   * `AdminError` coded `cancelled` when the user declines.
   */
  run<T>(
    action: string,
    call: () => Promise<T>,
    opts?: { sensitive?: boolean },
  ): Promise<T>;
  /** The inline prompt while one is open, else null. */
  prompt: ReactNode;
}

export function useFreshLogin(): FreshLogin {
  const { runtime, t } = useAdmin();
  const [pending, setPending] = useState<Pending | null>(null);
  const pendingRef = useRef<Pending | null>(null);
  pendingRef.current = pending;

  // A prompt left open when the component goes away declines.
  useEffect(() => () => pendingRef.current?.decline(), []);

  const run = useCallback(
    <T,>(
      action: string,
      call: () => Promise<T>,
      opts?: { sensitive?: boolean },
    ): Promise<T> =>
      runWithFreshLogin(
        {
          runtime,
          ask: () =>
            new Promise<void>((resolve, reject) => {
              const settle = (fn: () => void) => () => {
                setPending((cur) => (cur === entry ? null : cur));
                fn();
              };
              const entry: Pending = {
                action,
                agree: settle(resolve),
                decline: settle(() => reject(adminError(CANCELLED))),
              };
              // One prompt at a time: an earlier one still open is declined,
              // so its caller settles instead of waiting forever.
              pendingRef.current?.decline();
              pendingRef.current = entry;
              setPending(entry);
            }),
        },
        call,
        opts,
      ),
    [runtime],
  );

  const prompt = pending ? (
    <FreshLoginPrompt
      title={t("reauth.title", { action: pending.action })}
      body={t("reauth.body")}
      signInLabel={t("reauth.signIn")}
      cancelLabel={t("common.cancel")}
      onSignIn={pending.agree}
      onCancel={pending.decline}
    />
  ) : null;

  return { run, prompt };
}

export type GateState = "open" | "checking" | "prompt";

export interface FreshLoginGate {
  /**
   * `open`: show the form. `checking`: the login age is being read.
   * `prompt`: show `prompt` in place of the form.
   */
  state: GateState;
  prompt: ReactNode;
}

/**
 * Asks for a fresh sign-in before a sensitive form is shown, so a redirect
 * sign-in never throws away what the user typed. While `required` and the
 * login is older than five minutes (or of unknown age), `state` is
 * `prompt`. Once the login is fresh the gate stays open for this mount; the
 * submit-time check in `useFreshLogin` covers a login that ages meanwhile.
 * `onCancel`, when given, adds a Cancel button (and Escape).
 */
export function useFreshLoginGate(
  required: boolean,
  onCancel?: () => void,
): FreshLoginGate {
  const { runtime, t } = useAdmin();
  const [fresh, setFresh] = useState(false);
  const [checked, setChecked] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!required || fresh) return;
    let live = true;
    setChecked(null);
    void hasFreshLogin(runtime).then((ok) => {
      if (!live) return;
      if (ok) setFresh(true);
      setChecked(ok);
    });
    return () => {
      live = false;
    };
  }, [required, fresh, runtime]);

  async function signIn() {
    setBusy(true);
    setError(null);
    try {
      await runtime.reauthenticate({ maxAge: FRESH_LOGIN_MAX_AGE });
      if (await hasFreshLogin(runtime)) setFresh(true);
      else setError(t("errors.freshLogin"));
    } catch (err) {
      setError(friendlyError(err, t));
    } finally {
      setBusy(false);
    }
  }

  const state: GateState =
    !required || fresh ? "open" : checked === null ? "checking" : "prompt";

  const prompt =
    state === "prompt" ? (
      <FreshLoginPrompt
        title={t("reauth.continueTitle")}
        body={t("reauth.body")}
        signInLabel={t("reauth.signIn")}
        cancelLabel={t("common.cancel")}
        onSignIn={() => void signIn()}
        onCancel={
          onCancel &&
          (() => {
            setError(null);
            onCancel();
          })
        }
        busy={busy}
        error={error}
      />
    ) : null;

  return { state, prompt };
}

interface PromptProps {
  title: string;
  body: string;
  signInLabel: string;
  cancelLabel: string;
  onSignIn: () => void;
  /** Without it there is no Cancel button and Escape does nothing. */
  onCancel?: () => void;
  busy?: boolean;
  error?: string | null;
}

/**
 * Inline "sign in again" panel. Inline rather than a dialog so it can sit
 * inside the users dialogs without stacking modals. Focus moves to its
 * primary button; Escape cancels the prompt only.
 */
export function FreshLoginPrompt(props: PromptProps) {
  const titleId = useId();
  const bodyId = useId();
  const primary = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    primary.current?.focus();
  }, []);

  return (
    <div
      className="adm-reauth"
      role="group"
      // With nothing to cancel, Escape must not close the panel around it.
      data-no-escape={props.onCancel ? undefined : ""}
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      onKeyDown={(e) => {
        if (e.key === "Escape" && props.onCancel) {
          e.stopPropagation();
          props.onCancel();
        }
      }}
    >
      <span className="adm-reauth__mark" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="20" height="20">
          <rect
            x="5"
            y="10.5"
            width="14"
            height="10"
            rx="2"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          />
          <path
            d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <circle cx="12" cy="15.5" r="1.4" fill="currentColor" />
        </svg>
      </span>
      <div className="adm-reauth__text">
        <p id={titleId} className="adm-reauth__title">
          {props.title}
        </p>
        <p id={bodyId} className="adm-reauth__body">
          {props.body}
        </p>
        {props.error && (
          <p role="alert" className="adm-error adm-reauth__error">
            {props.error}
          </p>
        )}
      </div>
      <div className="adm-reauth__actions">
        {props.onCancel && (
          <button
            type="button"
            className="adm-btn adm-btn--ghost"
            onClick={props.onCancel}
          >
            {props.cancelLabel}
          </button>
        )}
        <button
          ref={primary}
          type="button"
          className="adm-btn adm-btn--primary"
          disabled={props.busy}
          aria-busy={props.busy || undefined}
          onClick={props.onSignIn}
        >
          {props.signInLabel}
        </button>
      </div>
    </div>
  );
}
