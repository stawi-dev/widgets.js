import type { AuthRuntime } from "@stawi/auth-runtime";
import { connectUnary } from "./connect.js";

/** Calls a procedure a manifest names, at `<apiBaseUrl><audiencePath><procedure>`. */
export interface AdminRpc {
  call<T = unknown>(
    audiencePath: string,
    procedure: string,
    body: unknown,
  ): Promise<T>;
}

export function createAdminRpc(deps: {
  runtime: Pick<AuthRuntime, "fetch">;
  apiBaseUrl: string;
}): AdminRpc {
  const base = deps.apiBaseUrl.replace(/\/+$/, "");
  return {
    call<T>(audiencePath: string, procedure: string, body: unknown) {
      const path = `/${audiencePath.replace(/^\/+|\/+$/g, "")}`;
      const proc = procedure.startsWith("/") ? procedure : `/${procedure}`;
      return connectUnary<T>(
        deps.runtime,
        `${base}${path === "/" ? "" : path}${proc}`,
        body,
      );
    },
  };
}
