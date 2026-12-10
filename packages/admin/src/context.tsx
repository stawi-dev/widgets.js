import { createContext, useContext } from "react";
import type { AuthRuntime } from "@stawi/auth-runtime";
import type { Translator } from "./i18n/index.js";
import type { TenancyClient } from "./services/tenancy-client.js";
import type { ProfileResolver } from "./services/profile-resolver.js";

export interface AdminContextValue {
  runtime: AuthRuntime;
  tenancy: TenancyClient;
  profiles: ProfileResolver;
  t: Translator;
  locale: string;
  /** Where invited people sign in. */
  signInUrl: string;
}

export const AdminContext = createContext<AdminContextValue | null>(null);

export function useAdmin(): AdminContextValue {
  const v = useContext(AdminContext);
  if (!v) throw new Error("[admin] component rendered outside <AdminRoot>");
  return v;
}
