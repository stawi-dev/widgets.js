import { useState } from "react";
import { useAdmin } from "../context.js";
import { friendlyError } from "../services/friendly.js";

export function SignIn() {
  const { runtime, t } = useAdmin();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signIn() {
    setBusy(true);
    setError(null);
    try {
      await runtime.ensureAuthenticated();
    } catch (err) {
      // Closing the sign-in window is a choice, not an error.
      if ((err as { code?: string })?.code !== "OAUTH_POPUP_CLOSED") {
        setError(friendlyError(err, t));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="adm-signin">
      <p>{t("auth.prompt")}</p>
      <button
        type="button"
        className="adm-btn adm-btn--primary"
        disabled={busy}
        onClick={() => void signIn()}
      >
        {t("auth.signIn")}
      </button>
      {error && (
        <p role="alert" className="adm-error">
          {error}
        </p>
      )}
    </div>
  );
}
