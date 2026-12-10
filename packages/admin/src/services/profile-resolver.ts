import type { AuthRuntime } from "@stawi/auth-runtime";
import { connectTransport } from "./connect.js";
import { toAdminError } from "./errors.js";

const SERVICE = "profile.v1.ProfileService";
const CACHE_LIMIT = 500;
const CONCURRENCY = 4;
/** Codes that mean "this caller may never read profiles": stop asking. */
const PERMISSION_CODES = new Set(["permission_denied", "API_FORBIDDEN"]);

/** What the member list shows for a person. */
export interface ProfileSummary {
  id: string;
  name?: string;
  email?: string;
  phone?: string;
}

export interface ProfileResolver {
  /** Resolves profile ids; ids that cannot be read are left out. */
  resolve(ids: string[]): Promise<Map<string, ProfileSummary>>;
}

export interface ProfileResolverDeps {
  runtime: Pick<AuthRuntime, "fetch">;
  /** Base URL of the profile service, e.g. `https://api.stawi.org/profile`. */
  profileApiBaseUrl: string;
}

interface ContactPayload {
  type?: unknown;
  detail?: unknown;
}

interface ProfilePayload {
  id?: unknown;
  properties?: { au_name?: unknown } | null;
  contacts?: ContactPayload[] | null;
}

const isEmail = (t: unknown) =>
  t === "EMAIL" || t === "CONTACT_TYPE_EMAIL" || t === 0;
const isPhone = (t: unknown) =>
  t === "MSISDN" || t === "CONTACT_TYPE_MSISDN" || t === 1;

function detailOf(
  contacts: ContactPayload[],
  match: (t: unknown) => boolean,
): string | undefined {
  const hit = contacts.find(
    (c) => match(c.type) && typeof c.detail === "string" && c.detail !== "",
  );
  return hit ? (hit.detail as string) : undefined;
}

function toSummary(p: ProfilePayload): ProfileSummary {
  const contacts = Array.isArray(p.contacts) ? p.contacts : [];
  const name = p.properties?.au_name;
  const email = detailOf(contacts, isEmail);
  const phone = detailOf(contacts, isPhone);
  return {
    id: String(p.id),
    ...(typeof name === "string" && name !== "" ? { name } : {}),
    ...(email !== undefined ? { email } : {}),
    ...(phone !== undefined ? { phone } : {}),
  };
}

/**
 * Batch name lookup with an LRU cache and at most four requests in flight.
 * A permission failure disables lookups for the session; the list then shows
 * raw profile ids.
 */
export function createProfileResolver(
  deps: ProfileResolverDeps,
): ProfileResolver {
  const rpc = connectTransport(deps.runtime, deps.profileApiBaseUrl, SERVICE);
  const cache = new Map<string, ProfileSummary>();
  let disabled = false;

  function remember(s: ProfileSummary): void {
    cache.delete(s.id);
    if (cache.size >= CACHE_LIMIT) {
      const oldest = cache.keys().next();
      if (!oldest.done) cache.delete(oldest.value);
    }
    cache.set(s.id, s);
  }

  return {
    async resolve(ids) {
      const out = new Map<string, ProfileSummary>();
      const missing: string[] = [];
      for (const id of new Set(ids.filter(Boolean))) {
        const hit = cache.get(id);
        if (hit) out.set(id, hit);
        else missing.push(id);
      }
      if (disabled || missing.length === 0) return out;

      let next = 0;
      const lane = async () => {
        while (next < missing.length && !disabled) {
          const id = missing[next++]!;
          try {
            const res = await rpc.unary<{ data?: ProfilePayload }>("GetById", {
              id,
            });
            if (typeof res.data?.id !== "string") continue;
            const summary = toSummary(res.data);
            remember(summary);
            out.set(id, summary);
          } catch (err) {
            if (PERMISSION_CODES.has(toAdminError(err).code)) disabled = true;
            // One unreadable profile must not sink the batch.
          }
        }
      };
      await Promise.all(
        Array.from({ length: Math.min(CONCURRENCY, missing.length) }, lane),
      );
      return out;
    },
  };
}
