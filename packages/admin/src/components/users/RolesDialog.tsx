import { useState, type FormEvent } from "react";
import { useAdmin } from "../../context.js";
import { friendlyError } from "../../services/friendly.js";
import { isFreshLoginCancelled } from "../../services/fresh-login.js";
import {
  useFreshLogin,
  useFreshLoginGate,
} from "../../hooks/use-fresh-login.js";
import { OWNER_ROLE } from "../../roles.js";
import type {
  Access,
  ServiceNamespace,
} from "../../services/tenancy-client.js";
import { Dialog } from "../Dialog.js";
import { RoleChecklist, orderRoles } from "./RoleChecklist.js";

interface RolesDialogProps {
  access: Access;
  name: string;
  roles: string[];
  namespaces: ServiceNamespace[];
  ownerLocked: boolean;
  onSaved: (access: Access) => void;
  onClose: () => void;
}

export function RolesDialog(props: RolesDialogProps) {
  const { tenancy, t } = useAdmin();
  const fresh = useFreshLogin();
  const [selected, setSelected] = useState(() => new Set(props.access.roles));
  const [rolesError, setRolesError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // A role the catalogue no longer lists is still shown, so it can be removed.
  const options = [
    ...props.roles,
    ...props.access.roles.filter((r) => !props.roles.includes(r)),
  ];

  const hadOwner = props.access.roles.includes(OWNER_ROLE);
  // Changing Owner needs a fresh sign-in before the change is made, not at
  // Save; cancelling puts the Owner box back.
  const gate = useFreshLoginGate(selected.has(OWNER_ROLE) !== hadOwner, () =>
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

  async function save(e: FormEvent) {
    e.preventDefault();
    setServerError(null);
    if (selected.size === 0) {
      setRolesError(t("roles.required"));
      return;
    }
    setBusy(true);
    try {
      const chosen = orderRoles(selected, props.roles);
      const ownerChanged = hadOwner !== chosen.includes(OWNER_ROLE);
      const updated = await fresh.run(
        t("reauth.roles"),
        () => tenancy.setAccessRoles(props.access.id, chosen),
        { sensitive: ownerChanged },
      );
      // A response without `access` must not blank the row's id or roles.
      props.onSaved({
        ...props.access,
        id: updated.id || props.access.id,
        profileId: updated.profileId || props.access.profileId,
        state: updated.state ?? props.access.state,
        roles: updated.roles.length > 0 ? updated.roles : chosen,
      });
    } catch (err) {
      if (!isFreshLoginCancelled(err)) setServerError(friendlyError(err, t));
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={t("rolesDialog.title", { name: props.name })}
      onClose={props.onClose}
    >
      {gate.prompt}
      <form
        noValidate
        onSubmit={(e) => void save(e)}
        className="adm-form"
        hidden={gate.state === "prompt"}
      >
        <RoleChecklist
          roles={options}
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
            {busy ? t("rolesDialog.saving") : t("rolesDialog.save")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
