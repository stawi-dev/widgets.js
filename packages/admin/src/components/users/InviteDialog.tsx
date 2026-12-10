import { useId, useState, type FormEvent } from "react";
import { useAdmin } from "../../context.js";
import { friendlyError } from "../../services/friendly.js";
import { isFreshLoginCancelled } from "../../services/fresh-login.js";
import {
  useFreshLogin,
  useFreshLoginGate,
} from "../../hooks/use-fresh-login.js";
import { OWNER_ROLE } from "../../roles.js";
import type { ServiceNamespace } from "../../services/tenancy-client.js";
import { Dialog } from "../Dialog.js";
import { RoleChecklist, orderRoles } from "./RoleChecklist.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+[1-9]\d{7,14}$/;

type Contact = { kind: "email" | "phone"; value: string };

/** Parses what was typed into an email or E.164 phone number, or null. */
export function parseContact(raw: string): Contact | null {
  const v = raw.trim();
  if (EMAIL.test(v)) return { kind: "email", value: v };
  const phone = v.replace(/[\s().-]/g, "");
  if (PHONE.test(phone)) return { kind: "phone", value: phone };
  return null;
}

interface InviteDialogProps {
  partitionId: string;
  roles: string[];
  namespaces: ServiceNamespace[];
  ownerLocked: boolean;
  onInvited: () => void;
  onClose: () => void;
}

interface Done {
  message: string;
  updated: boolean;
}

export function InviteDialog(props: InviteDialogProps) {
  const { tenancy, t, signInUrl } = useAdmin();
  const fresh = useFreshLogin();
  const id = useId();
  const [contact, setContact] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [contactError, setContactError] = useState<string | null>(null);
  const [rolesError, setRolesError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const [copied, setCopied] = useState(false);

  // Inviting an owner needs a fresh sign-in before the invite is sent;
  // cancelling unticks Owner. The typed contact lives here, not in the form.
  const gate = useFreshLoginGate(selected.has(OWNER_ROLE), () =>
    toggle(OWNER_ROLE),
  );

  function toggle(role: string) {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(role)) next.delete(role);
      else next.add(role);
      return next;
    });
    setRolesError(null);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = parseContact(contact);
    const cErr = contact.trim()
      ? parsed
        ? null
        : t("invite.contactInvalid")
      : t("invite.contactRequired");
    const rErr = selected.size === 0 ? t("roles.required") : null;
    setContactError(cErr);
    setRolesError(rErr);
    setServerError(null);
    if (cErr || rErr || !parsed) return;

    setBusy(true);
    try {
      const roles = orderRoles(selected, props.roles);
      const res = await fresh.run(
        t("reauth.invite"),
        () =>
          tenancy.inviteMember({
            partitionId: props.partitionId,
            contact: parsed.value,
            roles,
          }),
        { sensitive: roles.includes(OWNER_ROLE) },
      );
      const key =
        parsed.kind === "email" ? "invite.doneEmail" : "invite.donePhone";
      setDone({
        message: t(key, { contact: parsed.value, url: signInUrl }),
        updated: !res.accessCreated,
      });
      props.onInvited();
    } catch (err) {
      if (!isFreshLoginCancelled(err)) setServerError(friendlyError(err, t));
    } finally {
      setBusy(false);
    }
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard?.writeText(text);
      setCopied(true);
    } catch {
      // Clipboard blocked: the message stays on screen to copy by hand.
    }
  }

  function again() {
    setDone(null);
    setCopied(false);
    setContact("");
    setSelected(new Set());
  }

  const inputId = `${id}-contact`;
  const hintId = `${id}-hint`;
  const errId = `${id}-err`;

  return (
    <Dialog title={t("invite.title")} onClose={props.onClose}>
      {done ? (
        <div className="adm-success">
          <div role="status" className="adm-success__msg">
            <p>{done.message}</p>
            {done.updated && <p className="adm-hint">{t("invite.updated")}</p>}
          </div>
          <div className="adm-actions">
            <button
              type="button"
              className="adm-btn"
              onClick={() => void copy(done.message)}
            >
              {t("invite.copy")}
            </button>
            <span className="adm-copied" aria-live="polite">
              {copied ? t("invite.copied") : ""}
            </span>
            <span className="adm-actions__spacer" />
            <button
              type="button"
              className="adm-btn adm-btn--ghost"
              onClick={again}
            >
              {t("invite.another")}
            </button>
            <button
              type="button"
              className="adm-btn adm-btn--primary"
              onClick={props.onClose}
            >
              {t("invite.done")}
            </button>
          </div>
        </div>
      ) : (
        <>
          {gate.prompt}
          <form
            noValidate
            onSubmit={(e) => void submit(e)}
            className="adm-form"
            hidden={gate.state === "prompt"}
          >
            <div className="adm-field">
              <label htmlFor={inputId} className="adm-label">
                {t("invite.contact")}
              </label>
              <input
                id={inputId}
                className="adm-input"
                type="text"
                inputMode="email"
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                data-autofocus
                value={contact}
                aria-invalid={contactError ? true : undefined}
                aria-describedby={contactError ? `${hintId} ${errId}` : hintId}
                onChange={(e) => {
                  setContact(e.target.value);
                  setContactError(null);
                }}
              />
              <p id={hintId} className="adm-hint">
                {t("invite.contactHint")}
              </p>
              {contactError && (
                <p id={errId} className="adm-field-error">
                  {contactError}
                </p>
              )}
            </div>
            <RoleChecklist
              roles={props.roles}
              selected={selected}
              onToggle={toggle}
              namespaces={props.namespaces}
              ownerLocked={props.ownerLocked}
              error={rolesError}
              disabled={busy}
            />
            {fresh.prompt}
            {serverError && (
              <p role="alert" className="adm-error">
                {serverError}
              </p>
            )}
            <div className="adm-actions">
              <span className="adm-actions__spacer" />
              <button
                type="button"
                className="adm-btn adm-btn--ghost"
                onClick={props.onClose}
              >
                {t("common.cancel")}
              </button>
              <button
                type="submit"
                className="adm-btn adm-btn--primary"
                disabled={busy}
              >
                {busy ? t("invite.sending") : t("invite.send")}
              </button>
            </div>
          </form>
        </>
      )}
    </Dialog>
  );
}
