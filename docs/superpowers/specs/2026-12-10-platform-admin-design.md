# Platform admin: pluggable configuration and onboarding wizards (design)

Status: revised after owner review (2026-12-10). Step 1 is approved and in progress.
Date: 2026-12-10
Scope: a new `@stawi/admin` widget in this repo, an admin-manifest registry in
service-authentication `apps/tenancy`, encrypted secrets in service-settings
(service-profile `apps/settings`), and the admin RPCs that tenancy,
authentication, notification, checkout and opportunities must expose.

---

## 0. Decision summary (ADR)

### ADR-PA-1: One web admin widget renders service-owned admin manifests

**Context.** Onboarding a partition or a service currently means:

- SQL migrations in tenancy: 78 files on `origin/main`, holding 2,120 permission
  rows, 339 audience rows, 73 OAuth clients and 60 service accounts;
- env vars in the deployment repo (`CHECKOUT_PARTITION_METHODS`,
  `WHATSAPP_SEND_ROUTES`, `AUTH_PHONE_LOGIN_DISABLED_PARTITIONS`, …);
- setup Jobs.

No screen covers branding, login methods, channels, templates or payment
methods. Stawi CV is blocked by this: its partition `d7gi6lkpf2t67dlsqreg` falls
under `"*":["none"]` in `CHECKOUT_PARTITION_METHODS`, so checkout offers it no
payment methods.

**Decision.**

1. **One widget.** `@stawi/admin` is an embeddable React widget in widgets.js. It
   mounts with one script tag, or opens from the profile widget's admin button.
2. **Services own their admin screens.** Each service ships a small _admin
   manifest_: its forms, fields, validation, the RPCs they call, and a status
   check per wizard. Its setup Job publishes the manifest to a registry in
   tenancy, the same way permission manifests are published today
   (service-authentication ADR 0001). The widget renders whatever the registry
   returns. A new service appears without a migration or a widget release.
3. **Config lives in runtime stores, not migrations or env.**
   - Non-secret, partition-wide values go in tenancy partition `properties`, each
     written through its owning service's RPC. Branding and the layaway policy
     already work this way.
   - Secrets go in service-settings, encrypted.
   - Env vars remain only as platform-wide limits and the platform account.
4. **Secrets are encrypted and write-only.**
   - Encryption is AES-256-GCM under a per-tenant data key, wrapped by a master
     key held in SOPS.
   - Humans can set a secret but never read it back.
   - Only the consuming integration's service account can decrypt.
   - A new credential is verified before it becomes active.
   - Every change is audited.
5. **Authorisation reuses what exists.** Every admin action is an ordinary RPC
   with `method_permissions`, checked by Frame's interceptors against Keto.
   Access is granted through tenancy roles, never raw tuples.

**Rejected.**

- **Hard-coded admin screens:** every new service would need a widget release.
- **Thesa:** its Flutter console does not render descriptors, its BFF
  definitions are compiled into the service, and it is not deployed on k3s.
  Thesa is out of scope.

**Delivery** (§8):

- **Step 1** makes settings safe. It is approved and in progress.
- **Step 2** ships the widget with every wizard together.

---

## 1. Current state (verified in code, 2026-12-10)

Repos were read at `origin/main` where local checkouts lag. Paths are relative to
each repo.

### 1.1 Admin surfaces

| Surface                       | What it is                                                                                                                                                                                                                                                         |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `@stawi/profile` (this repo)  | React in a shadow DOM, using `@stawi/auth-runtime`, built as IIFE + ESM. `adminPanelUrl` (`packages/profile/src/types.ts:98`) shows an admin link for owner/admin roles                                                                                            |
| `@stawi/identity` (this repo) | Already an embeddable admin widget: members, roles and permission grants. Grants go through `TenancyService.GrantPermission` / `RevokePermission` / `ListServiceNamespaces` (`packages/identity/src/services/tenancy-client.ts`). It proves the pattern works here |
| opportunities `ui/admin`      | React 19 + Vite operations screens (sources, jobs, crawl settings, payer reviews). Requires admin/owner. Has no payment or notification config                                                                                                                     |
| commerce `ui/console`, Thesa  | Flutter back-office apps with hand-built screens. Out of scope                                                                                                                                                                                                     |

### 1.2 Where onboarding configuration lives today

| Item                           | Today                                                                                                                                                                                                                                                                                                                                                                                                                        | Runtime API present?                                                                  |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Partition create               | SQL `INSERT partitions`                                                                                                                                                                                                                                                                                                                                                                                                      | Yes: `TenancyService.CreatePartition` / `UpdatePartition`                             |
| Branding                       | Partition `properties`: `branding_name`, `branding_logo_url`, `branding_icon_url`, `branding_{primary,background,accent}_colour`, `support_email`, `support_url`, `privacy_policy_url`, `terms_of_service_url`, `locale`, `checkout_return_origins`. Read by service-payment `pkg/presentation/presentation.go`. Sign-in branding is on the unmerged branch `feat/login-partition-branding`, seeded by an `UPDATE` migration | `UpdatePartition` exists. No key validation, and it replaces the whole properties map |
| Currency                       | Nothing                                                                                                                                                                                                                                                                                                                                                                                                                      | —                                                                                     |
| Partition admins               | `ACCESS_BOOTSTRAP_GRANTS` env, applied by the tenancy setup Job (`business/access_bootstrap.go`)                                                                                                                                                                                                                                                                                                                             | Access/AccessRole RPCs exist; nothing resolves a contact to a profile at runtime      |
| Service-account grants         | SQL, e.g. `20261210_01_refund_layaway_grants.sql`                                                                                                                                                                                                                                                                                                                                                                            | Yes: `AuthContractService.UpdateServiceAccount`, which replaces the whole grant list  |
| OIDC clients                   | SQL `INSERT clients`, then `/_internal/sync/clients` pushes them to Hydra                                                                                                                                                                                                                                                                                                                                                    | Yes: `AuthContractService.CreateOAuthClient`                                          |
| Login methods                  | Env: `AUTH_PROVIDER_*`, `AUTH_PHONE_LOGIN_ENABLED`, `AUTH_PHONE_LOGIN_DISABLED_PARTITIONS`                                                                                                                                                                                                                                                                                                                                   | No                                                                                    |
| Notification routes            | SQL `routes` rows per partition                                                                                                                                                                                                                                                                                                                                                                                              | No route RPC                                                                          |
| Channel credentials            | WhatsApp: env `WHATSAPP_ACCESS_TOKEN` and friends, or settings JSON per route; `WHATSAPP_SEND_ROUTES` / `WHATSAPP_RECEIVE_ROUTES` map numbers to routes. SMTP: env only                                                                                                                                                                                                                                                      | Settings `Set` (plaintext)                                                            |
| Templates                      | `TemplateSave(name, language_code, data, extra)`. A partition's own copy wins over the root copy. The WhatsApp mapping is in `extra.whatsapp`. Opportunities `notify.SyncAll(replace=true)` overwrites templates from its setup Job, and its WhatsApp names are hard-coded (`stawi_job_matches`, `stawi_free_match`, `stawi_new_applicant`, `stawi_post_expiring`)                                                           | `TemplateSave` / `TemplateSearch`. No test send, no Meta approval status              |
| Payment methods per partition  | Env `CHECKOUT_PARTITION_METHODS`, parsed in `apps/checkout/service/business/methods.go:445-478`. The catalog is env `CHECKOUT_METHODS`                                                                                                                                                                                                                                                                                       | No                                                                                    |
| Provider credentials           | SOPS env (`FINCRA_*`, `PAWAPAY_*`). The Fincra and pawaPay resolvers also read a settings connection `tenant:<tid>[/partition:<pid>]`                                                                                                                                                                                                                                                                                        | Settings `Set` (plaintext)                                                            |
| Sandbox / live                 | Env per integration; Fincra also accepts `X-FINCRA_ENVIRONMENT` from a settings connection                                                                                                                                                                                                                                                                                                                                   | Partly                                                                                |
| Ledger accounts                | Created lazily at the first posting (`ledgerposting.go:335`)                                                                                                                                                                                                                                                                                                                                                                 | Nothing to move                                                                       |
| Stawi CV moderators and alerts | Not modelled anywhere                                                                                                                                                                                                                                                                                                                                                                                                        | —                                                                                     |

### 1.3 service-settings (owner question)

`service-profile/apps/settings`.

- **What it stores.** A ref (`Name, Object, ObjectID, Language, Module`) plus
  one opaque text value. Every row also carries tenant, partition and version.
  There is no unique constraint on the ref.
- **Scoping.**
  - Tenant and partition are enforced by Postgres row-level security from the
    caller's claims.
  - Module and object are filters only.
  - There is no partition → tenant fallback.
- **Encryption at rest: none.** The value is a plaintext `text` column, with no
  secret flag and no redaction.
- **Who can read.**
  - Owner, admin, **member** and service roles get both view and manage.
  - So any partition member can read every credential stored in their partition.
- **Audit.** A `SettingAudit` table exists, but nothing writes to it.
- **Bug.** `business/settings.go:53-58` can index an empty slice.
- **Prior art.** service-profile already encrypts contacts with key-id-tagged
  AES-256-GCM and supports an old key for rotation. Its config also ships
  hard-coded default keys (`apps/default/config/config.go:19-21`), which settings
  must not copy.

Step 1 fixes the access and audit gaps. Encryption is part of Step 2.

### 1.4 Registry precedent

Tenancy already stores service permission manifests at runtime:

- **Endpoint:** `POST /_internal/register/permissions`.
- **Who may publish:** the service account that owns the namespace. Ownership is
  pinned on first claim.
- **Storage:** the `service_namespaces` table.
- **Read side:** `ListServiceNamespaces`.

The admin registry is a sibling of this endpoint.

---

## 2. Architecture

```
host app ── <script admin.iife.js> ──► @stawi/admin (shadow DOM)
                                          │  1. ListAdminManifests (tenancy): forms the caller may use
                                          │  2. form loads, saves, checks ──► owning service (Connect, user token)
                                          ▼
                   tenancy registry ◄── setup Job: Frame WithAdminRegistration(manifest)
```

### 2.1 Embedding

- **Script tag:**
  `<script src="https://cdn.stawi.org/admin/<version>/admin.iife.js" integrity="sha384-…" crossorigin="anonymous" data-installation-id=… data-api-base-url=https://api.stawi.org>`.
  The script is pinned to an exact version with Subresource Integrity (SRI),
  because the admin handles credentials.
- **Profile widget:** a new `admin` option makes the existing admin button open
  `@stawi/admin` in a full-screen drawer.
- **React hosts** (opportunities `ui/admin`): `mount({ runtime, target })` with
  the host's shared auth runtime, the same as `@stawi/identity`.

### 2.2 Audiences

Admin RPCs need token audiences for tenancy, settings, notification, checkout and
the other services. Settings and notification are deliberately not baseline
audiences for public clients.

- An OAuth client flagged `properties.admin_console=true` gets the audiences of
  every registered admin service added at Hydra sync. This follows the existing
  `ensurePublicPlatformAudiences` pattern.
- Keto still decides every call, so the extra audiences grant nothing on their
  own.

### 2.3 Rendering

- **The widget holds no domain knowledge.** It renders forms and wizards from
  manifests.
- **Validation runs twice.** The manifest's rules give instant feedback in the
  form. The server re-validates every request with protovalidate, and its field
  errors are shown against the fields.
- **Status checks.** Each wizard has one check RPC returning
  `complete | incomplete | error` with a message. The onboarding checklist is the
  list of wizards with their check results, so no wizard progress is stored.
  Every save is idempotent, so retrying after a failure is safe.
- **Online only.** Manifests are cached for the session; there are no offline
  writes.

---

## 3. Admin manifest (minimal)

Each service declares its manifest in proto next to `service_permissions`, using
new messages in `common/v1/admin.proto`:

```proto
message AdminManifest {
  uint32 schema_version = 1;   // the widget refuses higher versions with "update the admin"
  string service = 2;          // == the service's permission namespace
  string audience_path = 3;    // e.g. "/checkout"
  repeated Wizard wizards = 4;
}

message Wizard {
  string id = 1;               // stable
  string title = 2;
  Scope scope = 3;             // PLATFORM (root operators) or PARTITION
  Rpc check = 4;               // returns ProbeResult{state, message}
  repeated Step steps = 5;
}

message Step {
  string id = 1;
  string title = 2;
  Rpc load = 3;                // current values; secrets come back as metadata only
  Rpc save = 4;
  repeated Rpc actions = 5;    // e.g. "Verify", "Send test", "Test charge"
  repeated Field fields = 6;
}

message Field {
  string path = 1;             // JSON path in the request
  FieldType type = 2;          // TEXT, EMAIL, URL, COLOUR, LOCALE, CURRENCY, ENUM, BOOL, NUMBER,
                               // SECRET, ORDERED_LIST, CONTACT, TEMPLATE_BODY
  bool required = 3;
  string pattern = 4;
  repeated string options = 5; // for ENUM / ORDERED_LIST
  string help = 6;
}

enum Scope { SCOPE_UNSPECIFIED = 0; PLATFORM = 1; PARTITION = 2; }

enum FieldType {
  FIELD_TYPE_UNSPECIFIED = 0; TEXT = 1; EMAIL = 2; URL = 3; COLOUR = 4; LOCALE = 5;
  CURRENCY = 6; ENUM = 7; BOOL = 8; NUMBER = 9; SECRET = 10; ORDERED_LIST = 11;
  CONTACT = 12; TEMPLATE_BODY = 13;
}

message ProbeResult {
  enum State { STATE_UNSPECIFIED = 0; COMPLETE = 1; INCOMPLETE = 2; ERROR = 3; }
  State state = 1;
  string message = 2;
}

message Rpc {
  string procedure = 1;        // e.g. "/checkout.v1.CheckoutService/UpdatePartitionMethods"
  string label = 2;
  bool reauth = 3;             // sensitive action: requires a fresh login (§6)
}
```

### 3.1 Registration

1. **Publish.** Frame gains `WithAdminRegistration(manifest)`, wired only on the
   setup path, the same way as `WithPermissionRegistration`. The setup Job POSTs
   the manifest to tenancy `/_internal/register/admin`.
2. **Ownership.** Tenancy accepts the manifest only from the service account that
   owns `manifest.service` in `service_namespaces`.
3. **Validation.** Every `procedure` must have a registered permission. Frame
   sends the procedure → permission map it already builds.
4. **Storage.** Tenancy upserts one row per service in `service_admin_manifests`.
   It is a gorm model, created by AutoMigrate. Re-publishing an unchanged
   manifest is a no-op.
5. **Discovery.** `ListAdminManifests` returns only the wizards, steps and actions
   whose permissions the caller holds in the current partition. Tenancy computes
   this with one batch Keto check. The widget therefore needs no separate
   permission call.

### 3.2 Versioning

- Ids are stable and fields are only ever added, following proto rules.
- `schema_version` changes only when the widget must change to render something
  new.

---

## 4. Secrets

### 4.1 Storage

service-settings gets a `SecretVal` gorm model, separate from plaintext settings:

- **Address:** the same ref settings already uses (`Module, Object, ObjectID,
Name`), so the existing Fincra, pawaPay and WhatsApp resolver lookups keep
  working.
- **`State`:** `pending`, `active` or `previous`, with a unique index per address
  and state.
- **Encrypted value:** `Ciphertext`, `Nonce`, `KEKID`.
- **Metadata:** `Fingerprint`, `SetBy`, `SetAt`, `VerifiedAt`.

### 4.2 Keys

- **Per-tenant data key.** Each tenant has a random 32-byte data key, stored
  wrapped in a `tenant_keys` table. AES-256-GCM encrypts the credential JSON,
  using the full address and state as associated data, so a ciphertext copied to
  another row will not decrypt.
- **Master key (KEK).** It lives in a SOPS-encrypted Kubernetes Secret mounted
  only into service-settings, with an active key and optionally a previous key.
  - There is no default value: settings refuses to start without the active key.
  - To rotate it, add a new active key; a one-off setup step rewraps the
    `tenant_keys` rows.
- **Shared code.** Profile's AES-GCM code moves into a shared package in
  service-profile, so both services use one implementation. Profile's
  hard-coded default keys are removed in the same change.

### 4.3 Access

As built in Step 1 (service-profile #727), the permissions in `service_setting`
are named `setting_secret_manage` (this table's `secret_write` and
`secret_metadata_view`) and `setting_secret_read` (`secret_read`). The short
names below refer to them.

| Permission             | Who                                                                                               | Grants                                                                                                                                                                                                      |
| ---------------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `secret_write`         | Owner, admin                                                                                      | `SetSecret`, `PromoteSecret`, `DeleteSecret`                                                                                                                                                                |
| `secret_metadata_view` | Owner, admin                                                                                      | `GetSecretMetadata`: fingerprint, who set it, when, verified                                                                                                                                                |
| `secret_read`          | No human role. Granted to the consuming integration's service account (pawaPay, Fincra, WhatsApp) | `ResolveSecret`, which returns the active value and the previous one (for webhook signature overlap). With `state=pending` it returns the pending value, used only by that integration's `VerifyConnection` |

- **No plaintext credentials.** Existing plaintext credential rows are encrypted
  and deleted by a one-off setup step.
- **`VerifyConnection`** is guarded by `secret_write`: whoever may set a
  credential may test it. The integration then resolves the pending value with
  its own service account.
- **Never shown back.** A secret field shows "Set · `3fa9c2e1` · by Jane, 3 Dec ·
  verified", with Replace and Remove buttons.
  - The typed value leaves the browser only in the `SetSecret` request.
  - It is cleared from widget state right after submit.
  - It never reaches logs or error hooks.

### 4.4 Verify, then promote

1. `SetSecret` stores the new credential as `pending`.
2. The integration's `VerifyConnection` makes one read-only provider call with the
   pending credential.
3. If that succeeds, `PromoteSecret` makes it `active`, and the old active value
   becomes `previous`, replacing any earlier previous value.
4. If it fails, the pending value is shown with the provider's error, to retry or
   discard.
5. A `setting.secret.changed` event clears the notification resolver's 5-minute
   cache.

Every set, promote, delete and verify writes an audit entry: actor, partition,
address and fingerprint, never the value.

---

## 5. Where each item moves

**One rule for every item:**

- Non-secret, partition-wide values go in tenancy partition properties, written
  only through the owning service's RPC (the layaway precedent).
- Secrets go in settings.
- Service-private lists go in the owning service's tables.
- Tenancy's `UpdatePartition` changes from replacing the whole properties map to
  merging keys, checked against the row version, so two services writing their
  own keys cannot overwrite each other.

| Item                         | New home                                                                                                                                                                         | Written by                                                                                                                                          | Retired                                                                                                              |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Partition, domain, branding  | Tenancy partition and its existing branding keys                                                                                                                                 | `CreatePartition`, `UpdatePartition`. Tenancy validates the branding keys with the rules `pkg/presentation` already applies (`#rrggbb`, https URLs) | `INSERT partitions` and branding `UPDATE` migrations for product partitions                                          |
| Locale, currency             | `locale` (existing), plus new `currencies` (ordered) and `default_currency`                                                                                                      | `UpdatePartition`                                                                                                                                   | —                                                                                                                    |
| Partition admins, moderators | Tenancy Access and AccessRole                                                                                                                                                    | New `InviteByContact(partition, contact, role)`, which reuses `access_bootstrap.go`'s logic at runtime                                              | `ACCESS_BOOTSTRAP_GRANTS`, except for the first root owner                                                           |
| OIDC client                  | Tenancy `clients`                                                                                                                                                                | `CreateOAuthClient` (exists)                                                                                                                        | `INSERT clients` for partitions                                                                                      |
| Login methods                | Property `auth_login_methods`                                                                                                                                                    | Authentication `UpdatePartitionLoginMethods`. Env stays as the platform limit: a method the platform has not configured cannot be enabled           | `AUTH_PHONE_LOGIN_DISABLED_PARTITIONS`                                                                               |
| Routes and channels          | Notification `routes`; non-secret ids (WhatsApp phone number id, WABA id) on the route                                                                                           | New `RouteService.Upsert` / `List`                                                                                                                  | SQL route seeds, `WHATSAPP_SEND_ROUTES`, `WHATSAPP_RECEIVE_ROUTES`                                                   |
| Channel credentials          | Settings secrets at the resolver's existing address                                                                                                                              | `SetSecret`, then `VerifyConnection`, then `PromoteSecret`                                                                                          | Per-route plaintext settings. The env token stays as the platform's own Stawi sender                                 |
| Templates                    | Notification templates (as now), plus `extra.managed_by` (`product` or `admin`)                                                                                                  | `TemplateSave`. An admin edit sets `admin`, and `SyncAll` skips admin-managed templates                                                             | —. Product defaults stay in code and are still synced by the setup Job                                               |
| WhatsApp template names      | `extra.whatsapp` (as now), plus `status` and `rejected_reason`                                                                                                                   | Template form. New `SyncWhatsAppTemplateStatus` reads Meta's template list on demand                                                                | Hard-coded names become defaults; `WHATSAPP_TEMPLATE_FREE_TEASER` is retired                                         |
| Payment methods              | Property `checkout_methods`: the set of enabled methods. The order is the fixed platform fallback chain (§7.4.1)                                                                 | New `CheckoutService.UpdatePartitionMethods`, which validates keys against the catalog and requires a card path                                     | `CHECKOUT_PARTITION_METHODS`. The catalog (`CHECKOUT_METHODS`) stays in env because it follows the deployed adapters |
| Payment account and mode     | Property `checkout_account_mode` (`platform` or `own`). With `own`, the environment (sandbox or live) is kept in the partition's settings connection, which Fincra already reads | Payments wizard                                                                                                                                     | —. The platform account stays in SOPS env                                                                            |
| Provider credentials         | Settings secrets at the resolvers' existing address (`tenant:<tid>/partition:<pid>`)                                                                                             | `SetSecret`, then `VerifyConnection`, then `PromoteSecret`                                                                                          | Plaintext settings rows                                                                                              |
| Stawi CV moderators          | A `moderator` partition role bound to a new opportunities `moderation_manage` permission                                                                                         | `InviteByContact(role=moderator)`                                                                                                                   | —                                                                                                                    |
| Stawi CV alert contacts      | Opportunities table of contact_ids                                                                                                                                               | Opportunities admin RPC                                                                                                                             | —                                                                                                                    |
| Ledger accounts              | Unchanged (created lazily)                                                                                                                                                       | —                                                                                                                                                   | —                                                                                                                    |

**Cutover.** The runtime value wins. If it is missing, the old env value is used
for one release, with a warning log. Then the env var and its parsing are
deleted.

**What stays in code or migrations, and why:**

- **Permission namespaces, method permissions, role bindings and Keto OPL.** They
  are the security schema, versioned with the code that enforces it and
  additive-only (ADR 0001).
- **The root seed:** root tenant and partition, tenancy's own service account,
  authentication's Hydra clients, and `seed-super-user`. Nothing can call an
  authenticated RPC before these exist.
- **Each new service's internal service account and its grants.** The platform
  section in the admin covers this: a "Service accounts" form that loads the full
  grant list and saves it with `UpdateServiceAccount`, checked against the
  version. Only the root seed stays in migrations.
- **Payment adapters and the method catalog,** because they are code.
- **Default product templates,** which are product content.
- **Infrastructure secrets:** master keys, Hydra secrets, DB credentials, the
  platform provider accounts, and the SMTP relay. They stay in SOPS.
- **Schema,** which stays in gorm models.

---

## 6. Authorisation

| Actor                 | Who                                                                      | Scope                                                                   |
| --------------------- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| Platform operator     | Owner or admin of the root partition (gets the `internal` role at login) | Every partition (switching via `X-Partition-Id`), plus platform wizards |
| Partition owner/admin | `owner` / `admin` role on the partition                                  | That partition and its children                                         |
| Moderator             | New role                                                                 | Stawi CV moderation only                                                |

**What each actor can do:**

- **Platform operators only:**
  - create tenants and top-level partitions;
  - edit service-account grants;
  - enable the platform payment account for a partition:
    `CheckoutService.SetPlatformAccountAllowed(partition, allowed)`, guarded by
    `checkout_platform_account_manage`. The permission is bound to owner and
    admin, but checkout checks it against the root partition, not the target
    one, so only platform operators pass. It writes the partition property
    `checkout_platform_account_allowed`.
- **Owner and admin, on their own partition:** everything else, which is
  branding, admins, the OIDC client, login methods, channels, templates,
  secrets, and payment methods.
- **Switching a partition's own provider account to live:** owner only.

**How it is enforced:**

- **Permissions.** New permissions are declared in proto and bound to the
  standard roles, so no grants are needed. These are
  `login_methods_manage`, `route_manage`, `secret_write`,
  `secret_metadata_view`, `checkout_methods_manage`, `checkout_live_manage`,
  `checkout_platform_account_manage` and `moderation_manage`.
  - The other new RPCs reuse existing or listed permissions: `InviteByContact`
    uses `access_manage` plus `permission_grant`; `SendTest`, `PreviewTemplate`
    and `SyncWhatsAppTemplateStatus` use `template_manage`; `CreateTestSession`
    uses `checkout_methods_manage`; `VerifyConnection` uses `secret_write`; the
    opportunities alert-contact RPCs use `moderation_manage`; the
    service-accounts form uses the existing `AuthContractService` permissions.
- **Every RPC is checked.** The widget only hides what `ListAdminManifests`
  leaves out; the services' own interceptors still check Keto on every call.
- **Re-authentication.** Actions marked `reauth` require a login from the last 5
  minutes: promoting a secret, going live, editing service-account grants, and
  deleting a route. The widget requests a fresh token with `max_age=300`.
- **Audit.** The `common/audit` interceptor is wired on every admin write RPC.
  The audit-service bug that skips platform operators (W5) is fixed in Step 1.

---

## 7. Wizards

Each wizard is declared in its owning service's manifest. The onboarding
checklist shows every wizard with its check result.

### 7.1 Partition (tenancy)

1. **Name and parent:** `CreatePartition`.
2. **Domain:** a unique hostname, saved with `UpdatePartition`. The wizard shows
   the DNS record to create.
3. **Branding:**
   - name, logo and icon (uploaded with `@stawi/file-upload`);
   - three colours;
   - support email and URL;
   - privacy and terms URLs;
   - a live preview of the checkout header and sign-in card.
4. **Locale and currencies.**
5. **Admins and moderators:** contact and role, via `InviteByContact`. If no
   profile exists for the contact, it gets a sign-up link.

The check passes when the branding keys are present and the partition has at
least one owner.

### 7.2 Authentication (authentication)

1. **OIDC client:**
   - a public client with redirect URIs derived from the domain;
   - created with `CreateOAuthClient`;
   - the client id is shown.
2. **Login methods:** checkboxes. Methods the platform has not configured are
   shown disabled.
3. **Phone sign-in:**
   - It can be enabled only when the notification check reports an active
     WhatsApp route and an approved verification template.
   - Otherwise the wizard says what is missing, and the login page keeps its "use
     email for now" notice.

The check passes when the client is synced to Hydra.

### 7.3 Notifications (notification)

1. **WhatsApp channel:**
   - phone number id and WABA id;
   - access token and app secret, entered as secrets;
   - a generated verify token and the webhook URL to paste into Meta.
2. **Email:** the From address. The platform relay sends it.
3. **Verify and test send:**
   - `VerifyConnection`, then `PromoteSecret`;
   - **Send test** calls a new `SendTest(route, template)` to the admin's own
     profile contact, so no number is typed in.
4. **Templates:**
   - a list showing source, languages, channels and WhatsApp status;
   - an editor for each channel's body and the subject;
   - **Preview** calls a new `PreviewTemplate(name, lang, sample values)`.
5. **WhatsApp template names:**
   - per template: the Meta template name, language and parameter order;
   - **Sync status** fetches the approval state from Meta;
   - `SendTest` refuses a template that is not approved.

The check passes when there is an active route, verified credentials, and an
approved mapping for every WhatsApp template in use.

### 7.4 Payments (checkout)

1. **Account:**
   - **Platform account:** the platform's merchant account. It can be chosen only
     if a platform operator has enabled it for this partition.
   - **Own keys:** the partition's own pawaPay and Fincra accounts.
2. **Providers** (own keys only). For pawaPay and Fincra:
   - the environment (sandbox or live; live is owner-only and needs
     re-authentication);
   - the credentials, entered as secrets;
   - `VerifyConnection`, then `PromoteSecret`;
   - the callback URLs, with copy buttons.
3. **Methods.** Toggles for the catalog methods the partition may use, saved
   with `UpdatePartitionMethods`. The order is not configurable: checkout
   applies the platform fallback chain (§7.4.1) to whatever is enabled. The
   wizard refuses to save a set that has no card path.

4. **Test charge.** A new `CheckoutService.CreateTestSession` with the admin as
   the payer.
   - In sandbox it uses the provider's test numbers.
   - In live it charges the minimum amount and refunds it automatically through
     the existing refund flow.

The check passes when the partition has at least one method and the last test
charge succeeded, with its callback received.

#### 7.4.1 Fallback chain (owner rule)

The chain is automatic and guaranteed. For the payer's contact and the
session's currency, checkout offers:

1. **pawaPay mobile money**, where the account serves the payer's network;
2. **another mobile-money rail**, Fincra mobile money in KES, GHS and UGX;
3. **always a card path**: Fincra card (USD, NGN, ZAR). Where the session's
   currency has no card method, the product's USD card alternative is offered,
   or else a hand-back to the product to pay by card.

A rail with no channel for the payer's country is skipped, and the next one
leads.

**What checkout does today** (service-payment `origin/main`, documented in
`docs/collection-production.md` under "Fallback chain: always a way to pay"):

- **Channel not enabled for a country.** `MethodRegistry.Resolve`
  (`apps/checkout/service/business/methods.go`) drops rails whose locality or
  currency doesn't match the payer. pawaPay is offered only from its live
  capability answer, which covers active countries and networks, is refreshed
  every 5 minutes, and is unused after an hour. When the payer's phone is
  served, pawaPay is ranked first and preselected; otherwise the next rail
  leads. Card has no locality, so it always remains if the currency allows it.
- **Rail fails at the provider.** Failure codes are classified in
  `business/failure.go`. Some codes mean the rail cannot take this payment:
  `CREDENTIALS_ERROR`, `CHANNEL_UNAVAILABLE`, `UNSUPPORTED_NETWORK`,
  `NETWORK_CLOSED`, `MARKET_NOT_ALLOWED`, amount out of range, and a stalled
  prompt (`PROVIDER_TEMPORARILY_UNAVAILABLE`). For those, the failure screen
  offers no resend on that rail. It also ranks the rail last (`MethodFilter.Avoid`)
  and preselects the next method (`next_after_unavailable`). Declines,
  insufficient funds and the payer cancelling are not rail failures, so the
  payer can retry the same rail.
- **The payer always confirms the next attempt.** Moving to the next rail is
  automatic, but the charge itself is not re-sent silently. That is correct: a
  mobile-money prompt needs the payer's approval, and Fincra's hosted pages
  need a redirect.
- **USD card.** A session carries product `alternatives` (at most five), and
  the page links the card alternative when no offered method takes card. With
  no alternative, the page shows a "Pay by card" hand-back
  (`?checkout_alternative=card&checkout_ref=`). Stawi CV already handles that
  hand-back (`apps/matching/service/http/v1/billing_card_alternative.go`).
- **`payment_fallback` extra.** This is not a rail fallback. It is the
  provider's manual instruction shown when a prompt does not arrive, for
  example "Dial \*170# …" for pawaPay.

**Real gaps:**

1. **Only the last failure is avoided.** `Avoid` holds a single method key: the
   method of the session's latest failed attempt. If pawaPay fails and then
   Fincra mobile money fails, the next render avoids only Fincra, so pawaPay
   ranks first again: a phone it serves scores +200. Fix: keep the set of
   rails that failed with an unavailable code in session metadata, rank all of
   them last, and never preselect one while another method is offered.
2. **A partition can switch off the card path.** The partition allowlist
   filters before the chain is applied. Stawi CV's `"*":["none"]` today removes
   every method, card included, and the resolver then returns nothing. Fix:
   `UpdatePartitionMethods` (§5) rejects a set without a card method, and an
   empty resolution still shows the hand-back.
3. **Own-keys partitions use the platform's view of pawaPay.** pawaPay's
   capability belongs to the worker's platform account, so a partition with its
   own pawaPay account may be offered countries its account doesn't serve, or
   miss ones it does. A missing credential only shows up after a failed attempt
   (`CREDENTIALS_ERROR`, which then falls back). Fix:
   - for partitions in `own` mode, include a method only when the partition has
     a verified, active credential for that provider;
   - derive pawaPay localities from that partition's own capability answer,
     fetched with its credentials when `VerifyConnection` passes, and refreshed
     with the existing capability refresh.

### 7.5 Stawi CV (opportunities)

1. **Moderators:** list them and invite with `InviteByContact(role=moderator)`.
2. **Alert contacts:** pick contacts from profiles; the list is stored as
   contact_ids.

---

## 8. Delivery

### Step 1: make settings safe

Approved. Delivered in service-profile #727 and #728.

- Add a `secret` flag to settings: secret values are write-only, readable only
  through `ResolveSecret` (`setting_secret_read`, held by no human role), and
  writing one needs `setting_secret_manage` (owner and admin).
- Fix the `Get` bug.
- Write `SettingAudit` entries.
- Add a unique index on settings refs.
- Fix audit W5, so platform operators are audited.

### Step 2: `@stawi/admin` with every wizard

Released once, together. Its internal building blocks, in build order:

1. **Registry.**
   - `common/v1/admin.proto`;
   - Frame `WithAdminRegistration`;
   - tenancy `service_admin_manifests` and `ListAdminManifests`;
   - key-merging `UpdatePartition`;
   - the `admin_console` audiences;
   - the `tenancy.partition.updated` event, emitted by `UpdatePartition`.
2. **Secrets.**
   - the shared encryption package (removing profile's default keys);
   - `SecretVal` and `tenant_keys`, with the master key from SOPS;
   - the Set, Promote, Delete, Metadata and Resolve RPCs;
   - encrypting existing plaintext rows;
   - resolvers switched to `ResolveSecret`.
3. **Service RPCs and manifests.**
   - Tenancy: `InviteByContact`, branding validation, and the service-account
     grants form.
   - Authentication: login methods.
   - Notification:
     - `RouteService`;
     - `SendTest`;
     - `PreviewTemplate`;
     - WhatsApp status sync;
     - `VerifyConnection`.
   - Checkout:
     - `UpdatePartitionMethods`;
     - `SetPlatformAccountAllowed` and the `checkout_platform_account_allowed`
       property;
     - clearing the `GetPartition` cache on `tenancy.partition.updated`;
     - account mode;
     - the three fallback-chain gaps in §7.4.1;
     - `CreateTestSession` with auto-refund.
   - pawaPay and Fincra: `VerifyConnection`.
   - Opportunities:
     - the `managed_by` guard in `SyncAll`;
     - the moderator role;
     - alert contacts.
4. **Widget.**
   - the renderer for the field types in §3;
   - the wizards, the checklist and secret fields;
   - the profile widget's `admin` option;
   - mounting in opportunities `ui/admin`.
5. **Cutover.**
   - set Stawi CV's payment methods, templates and moderators through the admin;
   - after one release, delete the retired env vars and their parsers.

**Size:** large, about 5 to 7 weeks for one engineer with agents. Each building
block lands behind the widget's release, and every service change is tested on
its own.

### Risks

1. **Stale caches.** Checkout caches `GetPartition`, and the notification
   resolver caches credentials. A wizard check reads through the consuming
   service, so a value shows "active" only once that service sees it. A
   `setting.secret.changed` event clears the notification resolver's cache, and
   a new `tenancy.partition.updated` event (emitted by `UpdatePartition`)
   clears checkout's `GetPartition` cache. Both events are part of Step 2.
2. **Template re-sync overwriting admin edits.** The `managed_by` guard and its
   test ship before templates become editable.
3. **Meta reachability.** It depends on the WARP egress. When Meta can't be
   reached, the status sync shows "unknown" and never blocks sends.
4. **A big single release.** Each service's new RPCs are additive and safe to
   deploy before the widget ships, so the release itself is a widget publish plus
   config cutover.

---

## 9. Decisions

### Defaults agreed with the owner

| Topic            | Decision                                                                                        |
| ---------------- | ----------------------------------------------------------------------------------------------- |
| Payment accounts | Support both the platform account and a partition's own keys                                    |
| Live test charge | Yes, with automatic refund                                                                      |
| Moderators       | A separate `moderator` role                                                                     |
| Master key       | SOPS for now                                                                                    |
| Thesa            | Out of scope                                                                                    |
| Payment fallback | Automatic, guaranteed chain: pawaPay, then another mobile-money rail, then always card (§7.4.1) |

### Still open

None.
