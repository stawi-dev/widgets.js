import { useEffect, useMemo, useState } from "react";
import type { AuthState } from "@stawi/auth-runtime";
import { AdminContext, type AdminContextValue } from "../context.js";
import { translator } from "../i18n/index.js";
import { createTenancyClient } from "../services/tenancy-client.js";
import { createProfileResolver } from "../services/profile-resolver.js";
import { createAdminRpc } from "../services/admin-rpc.js";
import type { AdminRootProps } from "../types.js";
import { SignIn } from "./SignIn.js";
import { Console } from "./Console.js";
import { PanelFrame } from "../panel/PanelFrame.js";

function join(base: string, segment: string): string {
  return `${base.replace(/\/+$/, "")}/${segment}`;
}

function defaultSignInUrl(): string {
  return typeof window !== "undefined" ? window.location.origin : "";
}

/**
 * The admin console. Waits for auth to settle, asks a signed-out user to
 * sign in, then renders the shell for the caller's partition.
 */
export function AdminRoot(props: AdminRootProps) {
  const { runtime, apiBaseUrl, locale = "en" } = props;
  const [authState, setAuthState] = useState<AuthState>(() =>
    runtime.getState(),
  );

  useEffect(() => runtime.onAuthStateChange(setAuthState), [runtime]);

  const ctx = useMemo<AdminContextValue>(
    () => ({
      runtime,
      tenancy: createTenancyClient({
        runtime,
        apiBaseUrl: props.tenancyApiBaseUrl ?? join(apiBaseUrl, "tenancy"),
      }),
      profiles: createProfileResolver({
        runtime,
        profileApiBaseUrl:
          props.profileApiBaseUrl ?? join(apiBaseUrl, "profile"),
      }),
      rpc: createAdminRpc({ runtime, apiBaseUrl }),
      t: translator(locale),
      locale,
      signInUrl: props.signInUrl || defaultSignInUrl(),
    }),
    [
      runtime,
      apiBaseUrl,
      props.tenancyApiBaseUrl,
      props.profileApiBaseUrl,
      locale,
      props.signInUrl,
    ],
  );

  let body = null;
  const panel = props.mode === "panel";
  if (authState === "authenticated" || authState === "refreshing") {
    body = (
      <Console
        requestedPartitionId={props.partitionId}
        initialView={props.initialView ?? "users"}
        panel={
          panel
            ? {
                section: props.section ?? null,
                onSectionChange: props.onSectionChange ?? (() => undefined),
              }
            : undefined
        }
      />
    );
  } else if (authState === "unauthenticated" || authState === "error") {
    body = <SignIn />;
  }

  return (
    <AdminContext.Provider value={ctx}>
      {panel ? (
        <div className="adm-root adm-root--panel" lang={locale}>
          <PanelFrame onClose={props.onClose ?? (() => undefined)}>
            {body ?? (
              <div className="adm-loading" role="status">
                {ctx.t("users.loading")}
              </div>
            )}
          </PanelFrame>
        </div>
      ) : (
        <div className="adm-root" lang={locale}>
          {body}
        </div>
      )}
    </AdminContext.Provider>
  );
}
