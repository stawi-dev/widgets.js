import { useState } from "react";
import { useAdmin } from "../../context.js";
import { friendlyError } from "../../services/friendly.js";
import { isFreshLoginCancelled } from "../../services/fresh-login.js";
import { useFreshLogin } from "../../hooks/use-fresh-login.js";
import { Dialog } from "../Dialog.js";

interface RemoveDialogProps {
  accessId: string;
  name: string;
  /** Removing an owner needs a recent sign-in. */
  owner: boolean;
  onRemoved: (accessId: string) => void;
  onClose: () => void;
}

export function RemoveDialog(props: RemoveDialogProps) {
  const { tenancy, t } = useAdmin();
  const fresh = useFreshLogin();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await fresh.run(
        t("reauth.remove"),
        () => tenancy.removeAccess(props.accessId),
        { sensitive: props.owner },
      );
      props.onRemoved(props.accessId);
    } catch (err) {
      if (!isFreshLoginCancelled(err)) setError(friendlyError(err, t));
      setBusy(false);
    }
  }

  return (
    <Dialog title={t("remove.title")} onClose={props.onClose} size="compact">
      <p>{t("remove.body", { name: props.name })}</p>
      {fresh.prompt}
      {error && (
        <p role="alert" className="adm-error">
          {error}
        </p>
      )}
      <div className="adm-actions">
        <span className="adm-actions__spacer" />
        <button
          type="button"
          className="adm-btn adm-btn--ghost"
          data-autofocus
          onClick={props.onClose}
        >
          {t("common.cancel")}
        </button>
        <button
          type="button"
          className="adm-btn adm-btn--danger"
          disabled={busy}
          onClick={() => void confirm()}
        >
          {busy ? t("remove.removing") : t("remove.confirm")}
        </button>
      </div>
    </Dialog>
  );
}
