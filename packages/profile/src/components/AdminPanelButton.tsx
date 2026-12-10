import { useRoles } from "../hooks/use-roles.js";
import { useT } from "../hooks/use-t.js";
import { ExternalLinkIcon, SettingsIcon } from "./Icons.js";

/** Partition owners and admins, and platform operators (`internal`). */
const ADMIN_ROLES = ["owner", "admin", "internal"];

interface AdminPanelButtonProps {
  /** Opens an external admin site in a new tab. */
  adminPanelUrl?: string;
  /** Opens the host's in-page admin settings; wins over the URL. */
  onOpenAdminPanel?: () => void;
}

export function AdminPanelButton({
  adminPanelUrl,
  onOpenAdminPanel,
}: AdminPanelButtonProps) {
  const roles = useRoles();
  const t = useT();

  const hasAccess = roles.some((r) => ADMIN_ROLES.includes(r));
  if (!hasAccess) return null;

  return (
    <div className="aiw-section">
      {onOpenAdminPanel ? (
        <button
          type="button"
          className="aiw-btn-admin"
          onClick={onOpenAdminPanel}
        >
          <SettingsIcon />
          {t("admin.settings")}
        </button>
      ) : (
        <a
          href={adminPanelUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="aiw-btn-admin"
        >
          <ExternalLinkIcon />
          {t("admin.open")}
        </a>
      )}
    </div>
  );
}
