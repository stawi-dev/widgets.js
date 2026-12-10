import { useAdmin } from "../../context.js";
import type { ProbeResult } from "../../manifest.js";

/** Complete / Needs setup / Error, or "Checking…" while the check runs. */
export function ProbeBadge({
  id,
  probe,
}: {
  id?: string;
  probe?: ProbeResult;
}) {
  const { t } = useAdmin();
  const state = probe?.state ?? "CHECKING";
  return (
    <span id={id} className="adm-badge" data-state={state}>
      {probe ? t(`probe.${probe.state}`) : t("probe.checking")}
    </span>
  );
}
