import { useSyncExternalStore } from "react";
import { AdminRoot } from "../components/AdminRoot.js";
import type { AdminRootProps } from "../types.js";
import type { PanelController } from "./controller.js";

interface PanelHostProps {
  panel: PanelController;
  root: AdminRootProps;
}

/** Renders the panel while the controller says it is open. */
export function PanelHost({ panel, root }: PanelHostProps) {
  const state = useSyncExternalStore(panel.subscribe, panel.get, panel.get);
  if (!state.open) return null;
  return (
    <AdminRoot
      {...root}
      mode="panel"
      section={state.section}
      onSectionChange={panel.setSection}
      onClose={panel.close}
    />
  );
}
