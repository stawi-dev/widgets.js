import { useAdmin } from "../../context.js";
import type { AdminManifest } from "../../manifest.js";

interface SetupViewProps {
  /** Not loaded yet: `ListAdminManifests` arrives in a later release. */
  manifests?: AdminManifest[];
}

/** Placeholder for the manifest-driven setup wizards. */
export function SetupView({ manifests = [] }: SetupViewProps) {
  const { t } = useAdmin();
  const wizards = manifests.flatMap((m) => m.wizards ?? []);
  return (
    <section className="adm-view" aria-labelledby="adm-setup-title">
      <header className="adm-view__head">
        <h3 id="adm-setup-title" className="adm-view__title">
          {t("setup.title")}
        </h3>
      </header>
      {wizards.length === 0 ? (
        <p className="adm-empty">{t("setup.empty")}</p>
      ) : (
        <ul className="adm-plain-list">
          {wizards.map((w) => (
            <li key={w.id}>{w.title}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
