import { useAdmin } from "../../context.js";
import { describeRole, humanise } from "../../roles.js";
import type { ServiceNamespace } from "../../services/tenancy-client.js";

interface RoleGuideProps {
  roles: string[];
  namespaces: ServiceNamespace[];
}

/** "What can each role do?": per role, per service, in plain words. */
export function RoleGuide({ roles, namespaces }: RoleGuideProps) {
  const { t } = useAdmin();
  return (
    <details className="adm-guide">
      <summary className="adm-guide__summary">{t("roles.guide")}</summary>
      <p className="adm-hint">{t("roles.guideLead")}</p>
      <div className="adm-guide__grid">
        {roles.map((role) => {
          const grants = describeRole(role, namespaces);
          const headId = `adm-guide-${role}`;
          return (
            <section
              key={role}
              className="adm-guide__role"
              data-role={role}
              aria-labelledby={headId}
            >
              <h4 id={headId} className="adm-guide__name">
                <span className="adm-dot" aria-hidden="true" />
                {humanise(role)}
              </h4>
              {grants.length === 0 ? (
                <p className="adm-hint">{t("roles.nothing")}</p>
              ) : (
                <dl className="adm-guide__grants">
                  {grants.map((g) => (
                    <div key={g.service} className="adm-guide__service">
                      <dt>{g.service}</dt>
                      <dd>
                        <ul>
                          {g.permissions.map((p) => (
                            <li key={p}>{p}</li>
                          ))}
                        </ul>
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </section>
          );
        })}
      </div>
    </details>
  );
}
