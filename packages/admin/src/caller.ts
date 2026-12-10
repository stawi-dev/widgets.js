import type { AuthRuntime } from "@stawi/auth-runtime";

/** Token role that marks a platform operator (owner/admin of the root partition). */
export const OPERATOR_ROLE = "internal";

/** Who is using the console, read from the access token. */
export interface Caller {
  profileId: string;
  /** The partition the token was issued for. */
  partitionId: string;
  roles: string[];
  /** Operators may pick any partition; everyone else is pinned to theirs. */
  isOperator: boolean;
}

function claim(claims: Record<string, unknown>, key: string): string {
  const v = claims[key];
  return typeof v === "string" ? v : "";
}

export async function readCaller(
  runtime: Pick<AuthRuntime, "getRoles" | "getClaims">,
): Promise<Caller> {
  const [roles, claims] = await Promise.all([
    runtime.getRoles(),
    runtime.getClaims(),
  ]);
  return {
    profileId: claim(claims, "profile_id") || claim(claims, "sub"),
    partitionId: claim(claims, "partition_id"),
    roles,
    isOperator: roles.includes(OPERATOR_ROLE),
  };
}
