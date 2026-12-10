import { useCallback, useEffect, useState } from "react";
import { useAdmin } from "../context.js";
import { readCaller, type Caller } from "../caller.js";
import { roleCatalog } from "../roles.js";
import type {
  Partition,
  ServiceNamespace,
} from "../services/tenancy-client.js";
import type { AdminView } from "../types.js";
import { Shell } from "./Shell.js";
import { UsersView } from "./users/UsersView.js";
import { SetupView } from "./setup/SetupView.js";
import { SettingsPanel } from "../panel/SettingsPanel.js";
import type { AdminSection } from "../panel/sections.js";

interface ConsoleProps {
  requestedPartitionId?: string;
  initialView: AdminView;
  /** Set in panel mode: the sectioned settings layout replaces the shell. */
  panel?: {
    section: AdminSection | null;
    onSectionChange: (s: AdminSection | null) => void;
  };
}

/**
 * Loads who the caller is, the role catalogue and (for operators) the
 * partition list, then picks the partition to administer.
 */
export function Console({
  requestedPartitionId,
  initialView,
  panel,
}: ConsoleProps) {
  const { runtime, tenancy, t } = useAdmin();
  const [caller, setCaller] = useState<Caller | null>(null);
  const [namespaces, setNamespaces] = useState<ServiceNamespace[]>([]);
  const [partitions, setPartitions] = useState<Partition[] | null>(null);
  const [partitionsFailed, setPartitionsFailed] = useState(false);
  const [partitionId, setPartitionId] = useState("");
  const [partitionName, setPartitionName] = useState<string | undefined>();
  const [view, setView] = useState<AdminView>(initialView);
  const [callerFailed, setCallerFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setCallerFailed(false);
    readCaller(runtime).then(
      (c) => {
        if (!live) return;
        setCaller(c);
        setPartitionId((c.isOperator && requestedPartitionId) || c.partitionId);
      },
      () => live && setCallerFailed(true),
    );
    // The catalogue only widens the role list; without it the standard
    // roles still work, so a failure here is not shown.
    tenancy.listServiceNamespaces().then(
      (ns) => live && setNamespaces(ns),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [runtime, tenancy, requestedPartitionId, attempt]);

  useEffect(() => {
    if (!caller?.isOperator) return;
    let live = true;
    tenancy.listPartitions().then(
      (list) => {
        if (!live) return;
        setPartitions(list);
        setPartitionId((cur) => cur || list[0]?.id || "");
      },
      () => live && setPartitionsFailed(true),
    );
    return () => {
      live = false;
    };
  }, [caller, tenancy]);

  useEffect(() => {
    if (!partitionId) return;
    const known = partitions?.find((p) => p.id === partitionId)?.name;
    if (known) {
      setPartitionName(known);
      return;
    }
    let live = true;
    setPartitionName(undefined);
    tenancy.getPartition(partitionId).then(
      (p) => live && setPartitionName(p.name),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [partitionId, partitions, tenancy]);

  const choose = useCallback((id: string) => setPartitionId(id), []);

  if (!caller && callerFailed) {
    return (
      <div role="alert" className="adm-banner adm-banner--error adm-pad">
        <span>{t("auth.callerError")}</span>
        <button
          type="button"
          className="adm-btn"
          onClick={() => setAttempt((n) => n + 1)}
        >
          {t("users.retry")}
        </button>
      </div>
    );
  }
  if (!caller) {
    return (
      <div className="adm-loading" role="status">
        {t("users.loading")}
      </div>
    );
  }
  if (!partitionId && !(caller.isOperator && partitions === null)) {
    return (
      <p role="alert" className="adm-error adm-pad">
        {t("auth.noPartition")}
      </p>
    );
  }

  if (panel) {
    return (
      <SettingsPanel
        caller={caller}
        partitionId={partitionId}
        partitionName={partitionName}
        partitions={partitions}
        partitionsFailed={partitionsFailed}
        onPartitionChange={choose}
        namespaces={namespaces}
        section={panel.section}
        onSectionChange={panel.onSectionChange}
      />
    );
  }

  return (
    <Shell
      caller={caller}
      partitionId={partitionId}
      partitionName={partitionName}
      partitions={partitions}
      partitionsFailed={partitionsFailed}
      onPartitionChange={choose}
      view={view}
      onViewChange={setView}
    >
      {!partitionId ? null : view === "users" ? (
        <UsersView
          key={partitionId}
          caller={caller}
          partitionId={partitionId}
          namespaces={namespaces}
          roles={roleCatalog(namespaces)}
        />
      ) : (
        <SetupView
          key={partitionId}
          caller={caller}
          partitionId={partitionId}
        />
      )}
    </Shell>
  );
}
