# Platform admin: pluggable configuration and onboarding wizards (design)

Status: proposed, for owner review. Nothing here is built yet.
Date: 2026-12-10
Scope: a new `@stawi/admin` widget in this repo, an admin-manifest registry in
service-authentication `apps/tenancy`, encrypted secrets in service-settings
(service-profile `apps/settings`), and the admin RPCs that tenancy,
authentication, notification, checkout, billing and opportunities must expose.

---

## 0. Decision summary (ADR)

### ADR-PA-1: One web admin widget renders service-owned admin manifests

**Context.** Onboarding a partition or a service currently means SQL migrations
in tenancy (78 files on `origin/main`, holding 2,120 permission rows, 339 audience
rows, 73 OAuth clients and 60 service accounts), env vars in the deployment repo
(`CHECKOUT_PARTITION_METHODS`, `WHATSAPP_SEND_ROUTES`,
`AUTH_PHONE_LOGIN_DISABLED_PARTITIONS`, …) and setup Jobs. No screen covers
partition branding, login methods, channels, templates or payment methods. Stawi CV
is blocked on exactly this: its partition `d7gi6lkpf2t67dlsqreg` is mapped to
`"*":["none"]` in `CHECKOUT_PARTITION_METHODS`, so checkout offers it no payment
methods.

**Decision.**

1. **Renderer: (C) a hybrid, built web-first.** Ship one renderer-neutral
   _admin manifest_ contract. The first and only renderer we build is
   `@stawi/admin`, an embeddable React widget in widgets.js. It can be mounted
   with one script tag, or opened from the profile widget's admin button. A
   Flutter renderer inside the Thesa console stays possible later because the
   contract is plain data. We do not build it now.
2. **Plug-in contract: each service declares its own admin surface.** The
   declaration (sections, wizard steps, forms, validation, actions bound to its
   own Connect RPCs, status probes) lives in its proto next to
   `service_permissions`. Frame publishes it from the setup Job to a tenancy
   registry. This works exactly like permission manifests (service-authentication
   ADR 0001). A new service appears in the admin once its setup Job runs, with no
   migration and no widget or tenancy release.
3. **Config lives in two runtime stores.**
   - **Non-secret, partition-wide values that many services read on the hot path**
     go in tenancy partition `properties`. Each key prefix is owned by exactly one
     service. This extends the precedent already set by branding and the
     `billing_layaway_*` keys.
   - **Secrets and service-private values** go in service-settings, with secrets
     envelope-encrypted and write-only.
   - Env vars become platform-wide ceilings and fallbacks. They no longer select
     per-partition behaviour.
4. **Secrets are encrypted, write-only and never echoed.**
   - Each secret is encrypted with AES-256-GCM under a per-tenant data key (DEK),
     and the DEK is wrapped by a key-encryption key (KEK) held only by the settings
     service.
   - Humans can write a secret but never read it back. Only the integration's
     service account can decrypt it.
   - Every change is audited.
   - A new credential is verified by the integration before it is promoted to
     active.
5. **Authorisation reuses what exists.** Every admin action is an ordinary RPC
   with `method_permissions`, enforced by Frame's tenancy and function
   interceptors against Keto. The widget only hides what the caller cannot do.
   Grants are tenancy roles, never raw tuples.

**Alternatives rejected.**

- **(A) alone, with hard-coded screens.** Every new service would need a widget
  release. That is not pluggable.
- **(B) Thesa now.** Thesa's Flutter console does not render descriptors; it is
  hand-coded `antinvestor_ui_*` packages. Its BFF holds central YAML
  definitions, so every service change needs a Thesa release. `thesa-ui`'s
  descriptor shape does not match the BFF's. Thesa is not deployed on k3s
  (marked "Deferred" in `deployment.manifests/docs/k3s/identity-ledger.md`).
  Choosing B means finishing three unfinished things before configuring one
  partition.

**Consequences.**

- **Positive:**
  - onboarding needs no migrations;
  - one line embeds the admin in any web app;
  - each service owns its admin surface the same way it owns its permissions;
  - the secrets gap in service-settings is closed.
- **Negative:**
  - a descriptor language to govern, kept a closed set (§2.4);
  - a renderer to maintain;
  - property-key ownership must be enforced in tenancy;
  - Flutter-native admin is deferred.

**Phase 1** (§7) unblocks Stawi CV in about 1.5 weeks without waiting for the
registry or the secrets work.

---

## 1. Current state (verified in code, 2026-12-10)

Repos were read at `origin/main` where local checkouts lag. Paths are relative to
each repo.

### 1.1 Admin surfaces

| Surface                       | Stack                                                                              | What it is                                                                                                                                                                                                                                                                                                                               |
| ----------------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@stawi/profile` (this repo)  | React, shadow DOM, `@stawi/auth-runtime`, IIFE + ESM                               | Has `adminPanelUrl` (`packages/profile/src/types.ts:98`), rendered as a link by `AdminPanelButton` for owner/admin roles                                                                                                                                                                                                                 |
| `@stawi/identity` (this repo) | Same                                                                               | An embeddable admin widget already: org units, members, roles, and a Permissions tab driven by a host-supplied `PermissionModel`. Grants through `TenancyService.GrantPermission` / `RevokePermission` / `ListServiceNamespaces` (`packages/identity/src/services/tenancy-client.ts`). It proves the embeddable-admin pattern works here |
| opportunities `ui/admin`      | React 19, Vite 6, Tailwind, TanStack Query                                         | Ops screens (sources, jobs, crawl settings in DB table `crawl_settings`, payer reviews, opt-outs). `AppGate` requires admin/owner. No payment or notification config                                                                                                                                                                     |
| commerce `ui/console`         | Flutter, Riverpod, go_router, `antinvestor_ui_core` `RouteModule`s                 | Hand-built back office. Does not use descriptors                                                                                                                                                                                                                                                                                         |
| service-thesa BFF             | Go, stateless; YAML `definitions/*.yaml` + hand-written OpenAPI `specs/*-svc.yaml` | Descriptor engine (pages, tables, forms, commands, lookups) plus `KetoPolicyEvaluator` capabilities. Definitions are compiled in (`hot_reload: false`, `strict_checksums: true`). Not deployed on k3s                                                                                                                                    |
| service-thesa `ui/`           | Flutter                                                                            | Hand-coded console; calls the BFF only for `/ui/capabilities` and analytics                                                                                                                                                                                                                                                              |
| `pitabwire/thesa-ui`          | Flutter, Riverpod, Drift offline cache                                             | Generic descriptor renderer. Last main commit 2026-03-01. Its `PageDescriptor` (`pageId`, `components[]`) does not match the BFF's (`id`, `table`, `sections`); no `/ui/workflows` on the BFF                                                                                                                                            |

### 1.2 Where onboarding configuration lives today

| Item                                 | Today                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Runtime API already present?                                                                                           |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Partition create                     | SQL `INSERT partitions` (14 in migrations)                                                                                                                                                                                                                                                                                                                                                                                                                                  | Yes: `TenancyService.CreatePartition` / `UpdatePartition`                                                              |
| Branding                             | Partition `properties` JSON: `branding_name`, `branding_logo_url`, `branding_icon_url`, `branding_{primary,background,accent}_colour`, `support_email`, `support_url`, `privacy_policy_url`, `terms_of_service_url`, `locale`, `checkout_return_origins`. Read by service-payment `pkg/presentation/presentation.go`; sign-in branding is on unmerged branch `feat/login-partition-branding`, seeded by an `UPDATE` migration `20261210_02_stawi_cv_partition_branding.sql` | Write via `UpdatePartition`; **no key validation**                                                                     |
| Locale / currency                    | `locale` property only; no currency field anywhere in tenancy                                                                                                                                                                                                                                                                                                                                                                                                               | —                                                                                                                      |
| Partition admins                     | `ACCESS_BOOTSTRAP_GRANTS` env JSON, applied by the tenancy setup Job (`business/access_bootstrap.go`)                                                                                                                                                                                                                                                                                                                                                                       | Access/AccessRole RPCs exist; nothing resolves a contact to a profile at runtime                                       |
| SA grants and audiences              | SQL (`service_account_authorization_{grants,permissions}`, `oauth_client_recipients`), e.g. `20261210_01_refund_layaway_grants.sql`                                                                                                                                                                                                                                                                                                                                         | Yes: `AuthContractService.UpdateServiceAccount` (v2). Note that it **replaces** the whole grant list                   |
| OIDC clients                         | SQL `INSERT clients` + `/_internal/sync/clients` → Hydra                                                                                                                                                                                                                                                                                                                                                                                                                    | Yes: `AuthContractService.CreateOAuthClient` / `UpdateOAuthClient`                                                     |
| Login methods                        | Env: `AUTH_PROVIDER_CONTACT_LOGIN_DISABLED`, `AUTH_PHONE_LOGIN_ENABLED`, `AUTH_PHONE_LOGIN_DISABLED_PARTITIONS`, `AUTH_PROVIDER_{GOOGLE,META,APPLE,MICROSOFT}_*`                                                                                                                                                                                                                                                                                                            | No                                                                                                                     |
| Notification routes                  | SQL `routes` rows per partition (mode tx/rx, route_type)                                                                                                                                                                                                                                                                                                                                                                                                                    | **No route RPC** in `proto/notification`                                                                               |
| Channel credentials                  | WhatsApp: service-wide env `WHATSAPP_ACCESS_TOKEN` / `WHATSAPP_PHONE_NUMBER_ID` override settings; per-route settings JSON `access_token`, `phone_number_id`, `app_secret`, `verify_token`; multi-number env `WHATSAPP_SEND_ROUTES`, `WHATSAPP_RECEIVE_ROUTES`. SMTP: env only. Resolver: `pkg/integration/credentials/credentials.go` (5-minute cache)                                                                                                                     | Settings `Set` (plaintext, see 1.3)                                                                                    |
| Templates                            | `TemplateSave(name, language_code, data, extra)`. Partition copy wins over root copy (`business/template_scope.go`). WhatsApp mapping on `extra.whatsapp = {name, language, languages, params, header_params, button_params}`. Opportunities `notify.SyncAll` writes into the Stawi CV partition with `replace=true` from the matching setup Job. Names are hard-coded: `stawi_job_matches`, `stawi_free_match`, `stawi_new_applicant`, `stawi_post_expiring`               | `TemplateSave` / `TemplateSearch`; layout preview at `POST /layout/preview`. **No test send, no Meta approval status** |
| Payment method catalog               | Env `CHECKOUT_METHODS` (JSON) and `CHECKOUT_ROUTES`                                                                                                                                                                                                                                                                                                                                                                                                                         | No                                                                                                                     |
| Payment methods per partition        | Env `CHECKOUT_PARTITION_METHODS='{"d7j42dspf2tfev9jfh40":[…],"*":["none"]}'`, parsed in `apps/checkout/service/business/methods.go:445-478`                                                                                                                                                                                                                                                                                                                                 | No                                                                                                                     |
| Provider credentials                 | SOPS env (`FINCRA_*`, `PAWAPAY_*`, `PAYSAFE_*`). Fincra, pawaPay and Yellowcard resolvers (`apps/integrations/*/service/credentials/resolver.go`) read settings connection `tenant:<tid>[/partition:<pid>]` → headers → env, and never mix accounts                                                                                                                                                                                                                         | Settings `Set` (plaintext)                                                                                             |
| Sandbox / live                       | Env per integration (`FINCRA_ENVIRONMENT=sandbox`, `PAWAPAY_ENVIRONMENT=sandbox`); Fincra also accepts `X-FINCRA_ENVIRONMENT` from a settings connection                                                                                                                                                                                                                                                                                                                    | Partly                                                                                                                 |
| Callbacks                            | Env `FINCRA_WEBHOOK_BASE_URL`, `PAWAPAY_CALLBACK_BASE_URL`                                                                                                                                                                                                                                                                                                                                                                                                                  | —                                                                                                                      |
| Layaway policy                       | Partition properties `billing_layaway_*`                                                                                                                                                                                                                                                                                                                                                                                                                                    | Yes: `BillingService.UpdateLayawayPolicy` (`layaway_policy_manage`). **This is the precedent this design generalises** |
| Ledger accounts                      | Created lazily at first posting (`ledgerposting.go:335`, ids from `pkg/ledgerchart`)                                                                                                                                                                                                                                                                                                                                                                                        | Nothing to move                                                                                                        |
| Stawi CV moderators / alert contacts | Not modelled as config anywhere                                                                                                                                                                                                                                                                                                                                                                                                                                             | —                                                                                                                      |

### 1.3 service-settings (owner question)

`service-profile/apps/settings`, proto `proto/settings/settings/v1/settings.proto`.

- **What it stores.**
  - `SettingRef{Name, Object, ObjectID, Language, Module}` points to a
    `SettingVal{Detail text}`.
  - Every row embeds Frame `BaseModel`, so it also carries tenant, partition,
    access and version.
  - A value is one opaque string (JSON by convention) with no type.
  - There is **no unique constraint** on the ref tuple.
- **Scoping.**
  - Tenant and partition are enforced only by Postgres row-level security (RLS)
    from the caller's claims.
  - Module, object, object_id and lang are query filters only.
  - **No fallback chain** exists (partition → tenant → global), even though the
    proto claims "most specific wins".
  - `Get` with no match returns an empty value, not NotFound.
  - `Search` is unimplemented.
  - Known bug: `business/settings.go:53-58` can index an empty slice.
- **Encryption at rest: none.**
  - `Detail` is a plaintext `text` column.
  - There is no secret flag, no redaction, no KMS and no envelope encryption.
- **Who can read.** The namespace is `service_setting` (`setting_view`,
  `setting_manage`).
  - **owner, admin, member** and **service** get view _and_ manage. Members get
    manage on purpose ("members may read and write their own settings").
  - operator and viewer get view.
  - The upshot: any partition member can read every credential stored in their
    partition today.
- **Audit.**
  - A `setting.audit` handler and a `SettingAudit` table exist, but nothing
    emits the event, so no history is written.
  - Tenancy wires no `common/audit` interceptor either.
- **Prior art for encryption.** service-profile already encrypts contacts with
  AES-256-GCM and key ids, plus an active key and an old key for rotation
  (`apps/default/config/encryption.go`, `DEK_ACTIVE_KEY_ID`,
  `DEK_ACTIVE_ENCRYPTION_TOKEN`, `DEK_OLD_ENCRYPTION_TOKEN`). Its config ships
  **hard-coded `envDefault` key material** (`apps/default/config/config.go:19-21`),
  which must not be copied into settings; see §4.

**Answer to the owner:** settings is scoped by tenant and partition through RLS,
and by module/object as a filter only. It is **not** encrypted at rest, and its
secrets are readable by every partition member. §4 fixes this, and it is Phase 0
of the plan (§7). Credential writes from any UI wait for it.

### 1.4 The registry precedent

Tenancy already runs a runtime service registry:

- `POST /_internal/register/permissions` accepts
  `{namespace, domain, permissions, role_bindings}` from the internal service
  account that owns the namespace.
- Entries are persisted to `service_namespaces`, with generation tracking and
  ownership pinned on first claim (ADR 0001,
  `docs/adr/0001-runtime-service-contract-registry.md`).
- `ListServiceNamespaces` exposes it.

It has no URL or UI metadata, and its decoder rejects unknown fields. The admin
registry (§2) is a sibling of this endpoint, not a change to it.

---

## 2. Architecture

### 2.1 Choice of renderer

| Criterion                 | (A) `@stawi/admin` web widget                                                                                             | (B) Thesa (descriptors)                                                                         | (C) Hybrid: one contract, web renderer now  |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------- |
| **One line in every app** | Yes. IIFE `<script data-…>` or `mount()`, same as profile and identity                                                    | No. A separate Flutter app at its own URL                                                       | Yes (via A)                                 |
| **Mobile-friendly**       | Responsive web works in mobile browsers and Flutter WebViews                                                              | Native Flutter, but the descriptor renderer is unfinished                                       | Web now; native later if needed             |
| **Team stack**            | TS/React. Stawi CV (current priority) is React; widgets.js already has auth-runtime, theming, i18n and the identity admin | Flutter. Commerce console and Thesa console                                                     | Matches the current priority                |
| **Offline needs**         | Little need: config writes must be validated server-side and touch secrets. Read-only manifest cache only                 | Drift offline cache exists in thesa-ui, but offline admin writes are unsafe                     | Not a requirement (§2.6)                    |
| **Pluggability**          | Only with a manifest contract (otherwise hard-coded)                                                                      | BFF YAML is central: every service change means a Thesa release, which breaks ADR 0001's intent | Service-owned manifests, registry discovery |
| **Work to first value**   | Renderer plus manifests                                                                                                   | BFF/renderer schema reconciliation, k3s deploy, a workflows API, then the screens               | Renderer plus manifests                     |

**Recommendation: C, delivered as A.** The manifest borrows Thesa BFF's proven
vocabulary (field types, `validation{min,max,min_length,max_length,pattern}`,
`depends_on`, visibility, action confirmation, command input mapping). A later
Thesa adapter could then translate manifests into its descriptors and serve them
to Flutter without changing any service.

### 2.2 Planes

| Plane           | Component                                                                                                                                                      | Responsibility                                                                                                                           |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| **Interaction** | `@stawi/admin` (new package)                                                                                                                                   | Renders the sections, forms, wizards and probes it discovers. Holds no domain knowledge. Shadow DOM, `@stawi/auth-runtime`, themes, i18n |
| **Control**     | Tenancy admin registry (new `service_admin_manifests` + `AdminRegistryService`)                                                                                | Stores manifests, filters them per caller, resolves service base URLs and audiences                                                      |
| **Execution**   | Owning services' admin RPCs                                                                                                                                    | Validation, writes, probes, test sends and test transactions                                                                             |
| **Data**        | Tenancy partition `properties` (owned key prefixes); service-settings (values and encrypted secrets); service-owned tables (routes, templates, crawl settings) | Runtime config                                                                                                                           |
| **Integration** | Hydra (clients), Meta Graph (template status), pawaPay/Fincra (credential checks, test transactions), apps/audit                                               | External effects                                                                                                                         |

```
host app ── <script admin.iife.js> ──► @stawi/admin (shadow DOM)
                                          │  1. ListAdminManifests (tenancy)
                                          │  2. BatchCheckPermissions (tenancy)
                                          │  3. Probe / form / action RPCs ──► owning service (Connect, user JWT)
                                          ▼
                   tenancy registry ◄── setup Job: Frame WithAdminRegistration(manifest)
                                                  (each service, like permissions)
```

### 2.3 Embedding

- **Standalone:**
  `<script src="https://cdn.stawi.org/admin/v0/admin.iife.js" data-installation-id=… data-api-base-url=https://api.stawi.org data-partition-id=…>`.
  The `v0` is the major-version pin. Hosts that pin an exact build also add
  `integrity="sha384-…" crossorigin="anonymous"`; the release publishes the
  hash. Because the admin handles credentials, the docs recommend the
  exact-version, Subresource Integrity (SRI) form.
- **From the profile widget:** a new optional `admin` prop. When it is set, the
  existing admin button lazy-loads `@stawi/admin` into a full-screen drawer
  instead of navigating to `adminPanelUrl`. `adminPanelUrl` keeps working.
- **In a React host** (opportunities `ui/admin`): `mount({ runtime, target })`
  with the host's shared `AuthRuntime`, as `@stawi/identity` already does.

Per this repo's `CLAUDE.md`, the new widget and the profile change ship as
separate tasks.

**OAuth audiences.** Human tokens need audiences for tenancy, settings,
notification, checkout and the rest. Settings and notification are deliberately
not baseline public-client audiences. Rather than hand-maintain recipients:

- a client flagged `properties.admin_console=true` gets the registered admin
  services' audiences added at Hydra sync;
- this mirrors `ensurePublicPlatformAudiences`;
- only owner/admin humans can use them, because Keto still gates every RPC.

### 2.4 Renderer rules

- **Closed component set:**
  - `section`, `form`, `wizard`, `table` (list + row actions), `probe` (status
    chip), `secret` (write-only field), `preview` (server-rendered HTML in a
    sandboxed iframe), `ordered_list` (drag-sort), `contact_picker` (resolves to
    a contact_id, never stores raw contacts), `custom`.
  - **`custom`** names a web component from an allow-listed CDN path. It is the
    escape hatch, so the descriptor language never grows into a programming
    language.
- **Validation runs twice.**
  - The client evaluates the manifest's declarative rules for fast feedback.
  - The server is authoritative (protovalidate on the RPC request), and its
    field violations map back onto fields by path.
- **The widget sends no tenancy headers** except `X-Partition-Id`, and only for
  platform operators switching partition. Frame already ignores those headers
  for non-internal callers (`EnrichTenancyClaims`).

### 2.5 Wizards across services

A _journey_ (for example `partition_onboarding`) is assembled from steps that
several services contribute, each tagged `journey`, `order` and `depends_on`.

- **No journey state is stored.** Each step declares a _probe_ RPC that
  answers `complete | incomplete | error` with a message. Resuming means
  re-running the probes.
- **Every step's action is idempotent,** keyed by a client-generated
  `idempotency_key` per step attempt. A failure mid-journey leaves the steps
  already done in place and visibly complete, and retry is safe.
- **There is no distributed transaction and no compensation.** Every step
  produces a valid, usable configuration on its own. For example, a partition
  with no payment methods is valid; it just cannot take payments.

### 2.6 Offline

Admin configuration is online-only:

- Manifests are cached in memory and `sessionStorage` with ETag revalidation.
- When offline the widget shows a read-only banner and disables actions.
- Nothing is queued for later replay, because a delayed secret or live-mode
  write is a hazard.

---

## 3. Plug-in contract

### 3.1 Declaration (proto, in `antinvestor/common`)

New `common/v1/admin.proto`, used as a service-level option next to
`service_permissions`:

```proto
message AdminManifest {
  uint32 schema_version = 1;            // descriptor language major (renderer compat)
  string service = 2;                   // == permission namespace, e.g. "service_checkout"
  string title = 3;                     // i18n key or literal
  string audience_path = 4;             // e.g. "/checkout" under OAUTH2_AUDIENCE_BASE_URL
  repeated AdminSection sections = 5;
  repeated WizardStep journey_steps = 6;
  repeated OwnedProperty partition_properties = 7; // key prefixes this service owns
}

message AdminSection {
  string id = 1;                        // stable, never reused
  string title = 2;
  Scope scope = 3;                      // PLATFORM | PARTITION
  string view_permission = 4;           // must be in this service's registered permissions
  repeated Probe probes = 5;
  repeated Form forms = 6;
  repeated Table tables = 7;
}

message Form {
  string id = 1;
  Binding load = 2;                     // RPC that returns current values (secrets come back as metadata only)
  Binding submit = 3;                   // RPC that writes
  repeated Field fields = 4;
  repeated Binding extra_actions = 5;   // e.g. "Send test", "Verify", "Sync approval status"
}

message Field {
  string path = 1;                      // JSON path in the request message
  FieldType type = 2;                   // TEXT, EMAIL, URL, COLOUR, LOCALE, CURRENCY, ENUM, BOOL, NUMBER,
                                        // SECRET, ORDERED_LIST, CONTACT, JSON, HTML_TEMPLATE
  bool required = 3;
  Validation validation = 4;            // min/max, min_len/max_len, pattern, message (Thesa-compatible)
  OptionsSource options = 5;            // static, or a lookup Binding
  string depends_on = 6;                // visibility predicate on another field
  string help = 7;
}

message Binding {
  string procedure = 1;                 // fully-qualified Connect procedure, e.g. "/checkout.v1.CheckoutService/UpdatePartitionMethods"
  string permission = 2;                // must equal the procedure's method_permissions
  map<string,string> input_map = 3;     // field path -> request path; ${partition_id} etc.
  Confirmation confirm = 4;             // text, plus require_reauth for sensitive actions (§6.3)
}

message Probe { string id = 1; Binding binding = 2; }  // returns common.v1.ProbeResult{state, message, detail_url}
message WizardStep { string journey = 1; string id = 2; int32 order = 3; repeated string depends_on = 4; string form_id = 5; string probe_id = 6; }
message OwnedProperty { string prefix = 1; string json_schema = 2; } // e.g. "checkout_" with schema
```

Services may keep the manifest in an embedded YAML or JSON file validated against
this proto, instead of proto options, when it is large. Either way it ships
**in the service's binary**.

### 3.2 Registration (no migration)

1. **Publishing.** Frame gains `frame.WithAdminRegistration(manifest)`, wired
   only on the setup early-return path, exactly like `WithPermissionRegistration`
   (golang-patterns rule 10). The setup Job POSTs to tenancy
   `/_internal/register/admin` with its internal service-account token.
2. **Validation and ownership.** Tenancy applies the ADR 0001 ownership rule:
   the caller's service account must already own `manifest.service` in
   `service_namespaces`. It also rejects the manifest unless:
   - every `Binding.permission` is in that namespace's registered permissions;
   - every `procedure` belongs to a service whose `service_permissions` carries
     that namespace (Frame sends the procedure → permission map it already builds
     with `permissions.BuildProcedureMap`);
   - `audience_path` is a canonical child of the audience base;
   - `schema_version` is supported;
   - no `partition_properties` prefix is already owned by another service.
3. **Storage.** Tenancy upserts `service_admin_manifests`, a gorm model
   (`data.BaseModel` + `Service` unique, `OwnerServiceAccountID`,
   `SchemaVersion`, `Version`, `Generation`, `Checksum`, `Manifest jsonb`,
   `RegisteredAt`). AutoMigrate creates it; there is no SQL. A changed checksum
   bumps the generation. The publish is idempotent, so a re-run setup Job is a
   no-op.
4. **Discovery.** `AdminRegistryService.ListAdminManifests` returns the manifests
   the caller can see (§6.2), with an ETag. A new service therefore appears in
   the admin after its first setup Job, with no tenancy, widget or deployment
   change.
5. **Removal.** A deleted owning service account hides its manifest. Sections
   removed from a new manifest disappear. Data written through them is untouched.

### 3.3 Versioning

| Axis                                   | Rule                                                                                                                                                                                                                                           |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `schema_version` (descriptor language) | Additive inside a major. The renderer declares the majors it supports. A manifest it cannot render shows as "Update the admin widget". Tenancy accepts the current and previous major during a transition. CDN path `/admin/v<major>/` pins it |
| Manifest content                       | Section and field ids are stable and never reused. Renames change `title` only                                                                                                                                                                 |
| Actions                                | Bound to proto procedures, so wire compatibility follows proto rules (add fields, never renumber). Removing an RPC requires removing its binding first; the registry rejects dangling bindings                                                 |
| Owned property schemas                 | JSON Schema per prefix. Changes must be backward compatible (new optional keys only). A breaking change needs a new key                                                                                                                        |

---

## 4. Secrets

### 4.1 Model

Secrets get their own gorm model in service-settings, `SecretVal`. Today
`SettingVal` is plaintext text, so secrets do not reuse it.

| Column                                   | Purpose                                                                                                                                                                                                                                     |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BaseModel`                              | Tenant, partition, version                                                                                                                                                                                                                  |
| `Module, Object, ObjectID, Name`         | Same address as today's settings refs, so the Fincra, pawaPay and WhatsApp resolvers keep their lookup keys (`tenant:<tid>/partition:<pid>`, route ids). **`uniqueIndex`** over (tenant, partition, module, object, object_id, name, state) |
| `State`                                  | `pending`, `active` or `previous` (see rotation)                                                                                                                                                                                            |
| `Ciphertext, Nonce`                      | AES-256-GCM over the JSON credential map                                                                                                                                                                                                    |
| `WrappedDEK, KEKID`                      | The DEK wrapped by the KEK, and the KEK version                                                                                                                                                                                             |
| `Fingerprint`                            | HMAC-SHA-256 (separate fingerprint key) of the plaintext, first 8 hex chars. Lets an admin tell which credential is set without revealing it                                                                                                |
| `SetBy, SetAt, VerifiedAt, VerifyResult` | Shown in the UI                                                                                                                                                                                                                             |

### 4.2 Envelope keys

- **DEK.** One per tenant, generated randomly and stored wrapped in a
  `tenant_keys` table (gorm model). The plaintext DEK is cached in process
  memory for at most 10 minutes.
- **AAD.** The full address (tenant, partition, module, object, object_id, name,
  state) is the AES-GCM additional data. A ciphertext copied to another row will
  not decrypt.
- **KEK.**
  - 32 bytes, held in a SOPS-encrypted Kubernetes Secret mounted only into
    `service-settings`, with `SETTINGS_KEK_ACTIVE_ID`, `SETTINGS_KEK_ACTIVE` and
    `SETTINGS_KEK_PREVIOUS_*`.
  - **There is no `envDefault`.** Settings fails at start if the active KEK is
    missing; this is the opposite of profile's hard-coded defaults.
  - A KMS or Vault transit backend can replace the KEK provider later behind the
    same interface. k3s has no Vault today; secrets are SOPS + age.
- **Code reuse.** Extract profile's key-id-tagged AES-GCM code into a shared
  package in service-profile (`pkg/envelope`), so profile and settings share one
  audited implementation. Profile's default-key issue is fixed in the same
  change.

### 4.3 Who can read

New permissions in `service_setting`, declared in proto and registered at
runtime; no migration.

| Permission             | Bound to                                                                                                                                                                           | Notes                                                                                                           |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `secret_write`         | owner, admin                                                                                                                                                                       | Write, rotate or delete a secret. Members never, unlike `setting_manage` today                                  |
| `secret_metadata_view` | owner, admin, operator                                                                                                                                                             | Fingerprint, set_by, set_at, verify result. Never ciphertext                                                    |
| `secret_read`          | **service role only**, granted explicitly by service-account policy to the integration that consumes it (`service-payment-fincra`, `-pawapay`, `service-notification-whatsapp`, …) | No human role binds it. Decryption happens only in the `ResolveSecret` RPC, for callers holding this permission |

- **RPCs:**
  - `SetSecret`, which always creates a `pending` version;
  - `PromoteSecret`;
  - `DeleteSecret`;
  - `GetSecretMetadata`;
  - `ResolveSecret`, the S2S call, which returns the active version and, for
    webhook verification, the `previous` one.
- **Plaintext settings.** The existing `Get`/`Set` paths refuse names that are
  registered as secret-bearing (`OwnedSecret` entries in the owning service's
  manifest), so credentials cannot be written as plaintext settings.
- **Existing plaintext credential rows** are migrated by a one-off setup step:
  encrypt, write the `SecretVal`, delete the plaintext row. That is a data
  fixture, which is allowed.

### 4.4 Never shown back

- The `SECRET` field renders as "Set · fingerprint `3fa9c2e1` · by Jane, 3 Dec ·
  verified ✓", with **Replace** and **Remove** buttons.
- The input is `autocomplete=off`. It is cleared from React state right after
  submit and never stored in `sessionStorage`.
- Network logs show the value only in the one `SetSecret` request body, over
  TLS.
- The widget's error and metric hooks never receive field values.

### 4.5 Verify, then promote

1. The admin saves the value. `SetSecret` stores it as `pending`.
2. The wizard calls the integration's `VerifyConnection(connection, state=pending)`.
   The integration resolves the pending secret and makes one read-only provider
   call:
   - **pawaPay:** active-configuration or availability call;
   - **Fincra:** business/wallet lookup;
   - **WhatsApp:** `GET /{phone_number_id}`;
   - **SMTP:** an `AUTH` handshake.
3. On success the wizard calls `PromoteSecret`: `pending` becomes `active` and
   the old `active` becomes `previous`. On failure the pending row is shown with
   the provider's message and can be retried or discarded.
4. A `setting.secret.changed` event is published. The notification resolver's
   5-minute cache calls `Forget()` on it, and payment resolvers, which have no
   cache, need nothing.

### 4.6 Rotation

- **Credential rotation** is run by an admin through the same flow.
- **`previous`** is kept for 7 days so webhooks signed with the old secret still
  verify. A Trustage schedule, registered in the settings setup Job, purges
  expired `previous` rows; one synchronous pass per run.
- **KEK rotation:** add a new KEK id as active and keep the old one as
  previous. A Trustage-triggered `RewrapDEKs` pass rewraps only the
  `tenant_keys` rows, and secret ciphertexts are untouched. The old KEK is
  removed once the count of rows under it reaches zero (a metric).
- **DEK rotation per tenant:** generate a new DEK and re-encrypt that tenant's
  rows in idempotent batches, using conditional update on `KEKID`/`Version`. No
  locks.

### 4.7 Audit

- **`apps/audit`.** Every `SetSecret`, `PromoteSecret`, `DeleteSecret` and
  `VerifyConnection` writes an entry with action, actor `profile_id`, acting
  partition (including operator impersonation), address, fingerprint and result.
  **Never the value.**
- **`SettingAudit`.** The existing table finally gets its events emitted, for
  plaintext settings too.
- **`ResolveSecret` by services** is not audited per call, because of volume.
  It is metered per service account and partition instead.

---

## 5. Moving onboarding config out of migrations and env

### 5.1 Where each item lives

**Where a value goes:**

- **Non-secret, partition-wide values read by more than one service, or on a hot
  path:** tenancy partition `properties`, under a prefix owned by one service.
  Written through that service's RPC, or tenancy's own for the `branding_`
  prefix.
- **Secrets:** settings `SecretVal`.
- **Service-private, structured or many-row data:** the owning service's tables,
  with runtime RPCs.

**Prefix ownership enforcement:**

- Tenancy's `UpdatePartition` merges properties key by key under optimistic
  concurrency (the `Version` column). Today it replaces the map, which can lose a
  concurrent layaway write.
- It rejects keys under a prefix owned by another service unless the caller is
  that service's account.
- Each owned prefix is validated against its registered JSON Schema.

| Item                                       | New home                                                                                                                                                                                                                       | Write path                                                                                                                                                                                                                                                                                                                                                           | Read path                                                                                 | Env / migration fate                                                                                                                                                                                                                                                  |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Partition creation                         | Tenancy (as now)                                                                                                                                                                                                               | `CreatePartition` from the wizard                                                                                                                                                                                                                                                                                                                                    | —                                                                                         | No more `INSERT partitions` for product partitions. Root seeds stay (§5.2)                                                                                                                                                                                            |
| Branding, domain                           | `partition.domain`; `branding_*`, `support_*`, `privacy_policy_url`, `terms_of_service_url`, `checkout_return_origins` (prefix owned by tenancy, schema = the rules `pkg/presentation` already applies: `#rrggbb`, https URLs) | `UpdatePartition`                                                                                                                                                                                                                                                                                                                                                    | `GetPartition` (cached by checkout; login once the branch merges)                         | The `20261210_02` branding `UPDATE` migration becomes unnecessary; set it through the wizard instead                                                                                                                                                                  |
| Locale / currency                          | `locale` (existing), `currencies` (new, ordered ISO 4217 list), `default_currency`                                                                                                                                             | `UpdatePartition`                                                                                                                                                                                                                                                                                                                                                    | Checkout and billing presentation                                                         | —                                                                                                                                                                                                                                                                     |
| Partition admins                           | Tenancy Access + AccessRole                                                                                                                                                                                                    | New `AccessService.InviteByContact(partition_id, contact, role)`, which lifts `access_bootstrap.go`'s resolve-contact → `CreateAccess` → `CreateAccessRole` → sync into a runtime RPC (needs `access_manage`). The contact is resolved through profile and is not stored                                                                                             | —                                                                                         | `ACCESS_BOOTSTRAP_GRANTS` stays only for the first root owner (bootstrap)                                                                                                                                                                                             |
| SA grants (platform)                       | Tenancy auth-contract tables (as now)                                                                                                                                                                                          | Manifest `requires` (peer namespace + permissions + audience) creates a **pending grant request**. A platform operator approves it in the admin, which calls a new `PatchServiceAccountGrants` (add/remove; no full-list replace, with an optimistic generation check). Per ADR 0002 these grants are on the product's platform service account, never per partition | —                                                                                         | `*_grants.sql` / `*_audience(s).sql` stop being written. Existing rows stay as data                                                                                                                                                                                   |
| OIDC clients                               | Tenancy `clients` (as now)                                                                                                                                                                                                     | `CreateOAuthClient` from the partition wizard: public, redirect URIs derived from the domain, `admin_console` flag for the admin host                                                                                                                                                                                                                                | `/_internal/sync/clients` → Hydra (unchanged)                                             | No more `INSERT clients` for partitions                                                                                                                                                                                                                               |
| Login methods                              | Partition property prefix `auth_` (owned by authentication): `auth_login_methods: ["email","phone","google",…]`                                                                                                                | Authentication `UpdatePartitionLoginMethods`                                                                                                                                                                                                                                                                                                                         | Login handler (with `GetPartition` cache)                                                 | Env stays as the **platform ceiling**: a provider without `AUTH_PROVIDER_*_CLIENT_ID`, or `AUTH_PHONE_LOGIN_ENABLED=false`, cannot be enabled per partition. `AUTH_PHONE_LOGIN_DISABLED_PARTITIONS` is replaced by the property; env read as fallback for one release |
| Notification routes                        | Notification `routes` table                                                                                                                                                                                                    | New `RouteService` (`List`, `Upsert`, `Enable`, `Disable`), with `route_manage` / `route_view`. Non-secret routing such as the WhatsApp `phone_number_id` moves onto the route row's properties                                                                                                                                                                      | Notification core                                                                         | SQL route seeds stop. `WHATSAPP_SEND_ROUTES` / `WHATSAPP_RECEIVE_ROUTES` are replaced by route properties, with env as fallback for one release                                                                                                                       |
| Channel credentials                        | Settings `SecretVal` at module `WhatsApp`, object id `notification.whatsapp`, name = route id (today's resolver address)                                                                                                       | `SetSecret` → `VerifyConnection` → `PromoteSecret`                                                                                                                                                                                                                                                                                                                   | Resolver gains `ResolveSecret`                                                            | `WHATSAPP_ACCESS_TOKEN` etc. stay as the _platform default sender_ only (the Stawi OTP number). SMTP relay credentials stay platform env (one Cloudflare relay); the per-partition From address is the `support_email` property                                       |
| Templates                                  | Notification templates (as now)                                                                                                                                                                                                | Admin edits via `TemplateSave`. A new `extra.managed_by = "product" \| "admin"` is set to `admin` on any admin edit. Opportunities `SyncAll(replace=true)` skips `admin`-managed templates unless run with `--force-product-templates`                                                                                                                               | Unchanged                                                                                 | Product defaults stay in code and the setup Job: they are product content versioned with the product. Admin edits survive re-syncs                                                                                                                                    |
| WhatsApp template mapping                  | `template.extra.whatsapp` (as now) plus `status`, `rejected_reason`, `category`, `status_synced_at`                                                                                                                            | Form on the template. New `SyncWhatsAppTemplateStatus(route_id)`, which reads Meta `GET /{waba_id}/message_templates` (through the WARP egress)                                                                                                                                                                                                                      | Worker uses `extra.whatsapp.name` (unchanged)                                             | Opportunities' hard-coded names become _defaults_ written by `SyncAll`, editable afterwards. `WHATSAPP_TEMPLATE_FREE_TEASER` is retired                                                                                                                               |
| Payment method catalog                     | Code / env (`CHECKOUT_METHODS`) for now. Later each payment integration's manifest declares the methods it provides                                                                                                            | —                                                                                                                                                                                                                                                                                                                                                                    | Checkout                                                                                  | Stays env in Phases 1-4 (it is tied to deployed adapters)                                                                                                                                                                                                             |
| Payment methods per partition              | Partition property prefix `checkout_` (owned by checkout): `checkout_methods: ["mobile_money","mobile_money_fincra","card"]`. **Order is priority and fallback order**                                                         | `CheckoutService.UpdatePartitionMethods` (`checkout_methods_manage`; validates keys against the catalog)                                                                                                                                                                                                                                                             | `ForPartition` reads the property through the cached `GetPartition`, with fallback to env | `CHECKOUT_PARTITION_METHODS` removed after one release. Note: today a parse error exits 0 (`cmd/main.go:108`), which goes away with it                                                                                                                                |
| Provider mode (live / sandbox) and account | Settings non-secret `X-<PROVIDER>_ENVIRONMENT` inside the partition's connection (Fincra already honours it), plus partition property `checkout_account_mode: platform \| own`                                                 | Payments wizard                                                                                                                                                                                                                                                                                                                                                      | Integration resolvers                                                                     | `*_ENVIRONMENT` env stays as the platform-account default                                                                                                                                                                                                             |
| Provider credentials                       | Settings `SecretVal` at the resolvers' existing address (`Fincra`/`Default`/`tenant:<tid>/partition:<pid>`, same for pawaPay)                                                                                                  | Wizard: `SetSecret` → integration `VerifyConnection` → `PromoteSecret`                                                                                                                                                                                                                                                                                               | Resolvers (`ResolveSecret`)                                                               | SOPS env stays for the **platform (house) account** used when `checkout_account_mode=platform`                                                                                                                                                                        |
| Callbacks                                  | Derived, not configured: `{API_HOST}/payment-<provider>/webhook/...`                                                                                                                                                           | Shown in the wizard to copy into the provider dashboard                                                                                                                                                                                                                                                                                                              | Probe: "last callback received" per partition                                             | Env base URLs stay (deployment-specific)                                                                                                                                                                                                                              |
| Layaway                                    | Unchanged (`billing_layaway_*`, `UpdateLayawayPolicy`)                                                                                                                                                                         | Billing manifest section                                                                                                                                                                                                                                                                                                                                             | —                                                                                         | Already runtime                                                                                                                                                                                                                                                       |
| Ledger accounts                            | Unchanged, created lazily                                                                                                                                                                                                      | Read-only probe in the payments section ("ledger ready for KES")                                                                                                                                                                                                                                                                                                     | —                                                                                         | Nothing to move                                                                                                                                                                                                                                                       |
| Stawi CV moderators                        | Tenancy roles: a `moderator` partition role (runtime `PartitionRole` RPC) bound to an opportunities `moderation_manage` permission in its proto `role_bindings`                                                                | `InviteByContact(role=moderator)`                                                                                                                                                                                                                                                                                                                                    | Keto through the opportunities interceptor                                                | None existed                                                                                                                                                                                                                                                          |
| Stawi CV alert contacts                    | Opportunities-owned table (contact_ids only, per the contact-id rule), like `crawl_settings`                                                                                                                                   | Opportunities admin RPC from its manifest section                                                                                                                                                                                                                                                                                                                    | Opportunities                                                                             | None existed                                                                                                                                                                                                                                                          |

### 5.2 What stays in code or migrations, and why

| Stays                                                                                                                                                    | Why                                                                                                                                                                                      |
| -------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Permission namespaces, `method_permissions`, role bindings, OPL                                                                                          | Security schema. It must be reviewed, versioned with the code that enforces it, and be additive-only (ADR 0001). Keto OPL ships through `opl-push`                                       |
| Greenfield root seed: root tenant/partition, tenancy's own service account and client, Hydra system clients for authentication itself, `seed-super-user` | Bootstrap. Nothing can call an authenticated RPC before these exist                                                                                                                      |
| Each new service's own internal service account (ADR 0001 step 1)                                                                                        | Created by a platform operator, today by migration. **Phase 6 moves it to the admin** (a "Register service" platform section calling `CreateServiceAccount`). Only the root seed remains |
| Payment adapters and the method catalog                                                                                                                  | Code. A method is useful only if its adapter is deployed                                                                                                                                 |
| Product default templates                                                                                                                                | Product content, synced in the setup Job, overridable at runtime (§5.1)                                                                                                                  |
| KEKs, Hydra secrets, DB credentials, platform provider accounts, SMTP relay                                                                              | Infrastructure secrets; SOPS                                                                                                                                                             |
| Platform ceilings / kill switches (`AUTH_PHONE_LOGIN_ENABLED`, provider client ids)                                                                      | Operator safety. A partition can only narrow them                                                                                                                                        |
| Schema                                                                                                                                                   | Gorm models + AutoMigrate. SQL only for data fixtures                                                                                                                                    |

### 5.3 Cutover rule

For every moved item: the runtime value wins. If it is absent, the old env value
is used, with a `config_fallback_used{item,partition}` counter and a log line. When
the counter has been zero for one release, the env var and its parsing are
deleted. No dual writes.

---

## 6. Authorisation

### 6.1 Actors

| Actor                    | Who                                                                                                | Scope                                                                                  |
| ------------------------ | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| **Platform operator**    | Owner/admin of the root partition. Gets the `internal` role at consent (`login_step_4_consent.go`) | Every partition, via `X-Partition-Id` (`EnrichTenancyClaims`); platform-scope sections |
| **Partition owner**      | `owner` role on the partition                                                                      | That partition and its children                                                        |
| **Partition admin**      | `admin` role                                                                                       | Same as owner, except `tenant_manage` and live-mode switch on the platform account     |
| **Operator / viewer**    | Existing roles                                                                                     | Read-only sections and probes                                                          |
| **Moderator** (Stawi CV) | New partition role                                                                                 | Opportunities moderation only                                                          |

### 6.2 What each actor can see and do

| Capability                                                | Operator | Owner | Admin | Permission                                          |
| --------------------------------------------------------- | -------- | ----- | ----- | --------------------------------------------------- |
| Create tenant / top-level partition                       | ✓        | –     | –     | `service_tenancy:tenant_manage`, `partition_manage` |
| Create child partition                                    | ✓        | ✓     | ✓     | `partition_manage`                                  |
| Branding, locale, currency, domain                        | ✓        | ✓     | ✓     | `partition_manage`                                  |
| Invite admins / moderators                                | ✓        | ✓     | ✓     | `access_manage`, `role_manage`                      |
| OIDC client for the partition                             | ✓        | ✓     | ✓     | `client_manage`                                     |
| Login methods (within platform ceiling)                   | ✓        | ✓     | ✓     | `service_authentication:login_methods_manage` (new) |
| Approve service-account grant requests, register services | ✓        | –     | –     | `service_account_manage` (root partition only)      |
| Routes / channels                                         | ✓        | ✓     | ✓     | `service_notification:route_manage` (new)           |
| Templates and WhatsApp mapping                            | ✓        | ✓     | ✓     | `template_manage` (exists)                          |
| Write channel / provider secrets                          | ✓        | ✓     | ✓     | `service_setting:secret_write` (new)                |
| Payment methods and order                                 | ✓        | ✓     | ✓     | `service_checkout:checkout_methods_manage` (new)    |
| Switch the partition's own account to live                | ✓        | ✓     | –     | `checkout_live_manage` (new)                        |
| Use the platform (house) account                          | ✓        | –     | –     | `checkout_live_manage` at root                      |
| Layaway policy                                            | ✓        | ✓     | ✓     | `layaway_policy_manage` (exists)                    |

- **Filtering.** `ListAdminManifests` returns only the sections whose
  `view_permission` the caller holds. The widget then calls a new
  `TenancyService.BatchCheckPermissions(namespace/permission pairs)` to enable
  actions. Thesa's `/ui/capabilities/batch-check` is not used, because Thesa is
  not deployed.
- **Enforcement.** Filtering is cosmetic. The owning service's
  `FunctionAccessInterceptor` checks Keto on every RPC.
- **Grant model.** All new permissions are declared in proto and bound to
  standard roles, so they work without grants (per the owner's "standard,
  automatic" grant model). Extra grants go through tenancy
  `GrantPermission` / partition roles, never tuples.

### 6.3 Sensitive actions

These actions carry `confirm.require_reauth`:

- `PromoteSecret`;
- switching to live;
- approving service-account grants;
- deleting routes or partitions.

The widget asks the auth-runtime for a fresh token (`max_age=300`). The server
checks that `auth_time` is within 5 minutes and returns
`FailedPrecondition(reauth_required)` otherwise.

### 6.4 Audit

- **Interceptor.** The `common/audit` interceptor (audit v2 design) is wired on
  the admin-mutation RPCs of tenancy, authentication, settings, notification,
  checkout, billing and opportunities. Tenancy has none today.
- **Prerequisite.** Audit v2 weakness W5 must be fixed first.
  `shouldSkipInternal` currently skips the `internal` role, which means **platform
  operators are never audited**.
- **Entry contents.** Actor `profile_id`, acting partition, procedure, target
  ids, and a field-level diff of non-secret values. Secrets get a fingerprint
  only.
- **Viewing.** The admin's Audit section reads `ListAuditEntries`, filtered to
  the partition.

---

## 7. Wizards, step by step

Each step names the RPC it calls and the probe that marks it complete.

### 7.1 New partition (`journey: partition_onboarding`)

1. **Name and parent.** Name, description, parent (operator: any; owner: own
   subtree). Calls `CreatePartition` with an idempotency key. Probe:
   `GetPartition` exists.
2. **Domain.** Hostname, validated unique (`GetPartition` by domain), then
   `UpdatePartition(domain)`. The wizard shows the DNS record to create. Probe:
   the domain resolves and serves the expected partition.
3. **Branding.**
   - Fields: display name, logo and icon (uploaded through `@stawi/file-upload`
     to files; stores an https URL), the three `#rrggbb` colours, support email
     and URL, privacy and terms URLs.
   - A live preview renders the checkout header and the sign-in card from the
     values.
   - Writes with `UpdatePartition`, merging properties.
   - Probe: required branding keys present.
4. **Locale and currency.** `locale` (BCP-47, validated `^[a-z]{2}(-[A-Z]{2})?$`),
   then the `currencies` ordered list and `default_currency`. Probe: present.
5. **Admins.** Contacts (email or phone) and a role (owner, admin or moderator),
   via `InviteByContact`. If no profile exists for a contact, the invite stays
   pending and sends a sign-up link. Probe: at least one owner.
6. **Hand-off.** A summary with probe states, and links into the Authentication,
   Notifications and Payments wizards. Each of these is also contributed to the
   same journey, so the onboarding checklist shows all of them.

### 7.2 Authentication (`journey: partition_onboarding`, contributed by authentication)

1. **OIDC client.** Generates a public client: redirect URIs
   `https://<domain>/…`, post-logout URIs, scopes `openid offline_access profile`,
   the product audiences picked from registered services. Calls
   `CreateOAuthClient`. The client id is shown (it is not secret). Probe: the
   client is synced to Hydra (`synced_at` set).
2. **Login methods.**
   - Checkboxes for email, phone, Google, Meta, Apple and Microsoft.
   - Methods the platform has not configured show as disabled, with "not
     available on this platform".
   - Writes with `UpdatePartitionLoginMethods`.
3. **Phone availability.**
   - Phone can be enabled only when the notifications probe reports an active tx
     route (WhatsApp or SMS) for this partition, or for the root OTP priority
     route, **and** an `APPROVED` `template.profilev1.contact.verification`
     mapping.
   - Otherwise the step explains what is missing and shows the existing "use
     email for now" notice preview (the owner's 2026-12-10 decision).
4. **Test sign-in.** Opens the partition's login page in a new tab with a test
   `login_hint`. Probe: a successful login on this client in the last hour.

### 7.3 Notifications

1. **Channels.** Per channel, create or enable a route with `RouteService.Upsert`.
   - **WhatsApp:**
     - `phone_number_id` and WABA id (non-secret, on the route);
     - access token and app secret (secret, through `SetSecret`);
     - verify token, which is generated and shown once for the Meta webhook
       config;
     - the webhook URL to paste into Meta.
   - **Email:** the From address (non-secret). The platform relay is used.
     - Phase 6 adds bring-your-own SMTP: host and port plus secret credentials.
   - **SMS:** optional. Africa's Talking is not deployed (owner, 2026-12-03).
2. **Verify and test send.**
   - `VerifyConnection` validates the credentials, then `PromoteSecret`.
   - **Send test** calls a new `NotificationService.SendTest(route_id,
template, contact)`. The recipient is the admin's own profile contact, so no
     raw number is typed or stored.
   - The result shows the delivery status from the message status stream.
3. **Templates.**
   - The list is `TemplateSearch` for the partition, with columns for source
     (`product` or `admin`), languages, channels and WhatsApp status.
   - The editor has per-channel bodies (`html`, `text`, `sms`, `whatsapp`) and a
     subject.
   - **Preview** calls `POST /layout/preview`; Phase 4 adds a template-level
     `PreviewTemplate(name, lang, sample_vars)`.
4. **WhatsApp template mapping.**
   - Per template, fields for: Meta template name, language map, and the
     `params`, `header_params` and `button_params` order.
   - **Sync status** calls `SyncWhatsAppTemplateStatus(route_id)`, which stores
     `APPROVED`, `PENDING`, `REJECTED` (with reason) or `PAUSED`, plus
     `status_synced_at`.
   - A Trustage schedule re-syncs every 6 hours.
   - A template mapped to a non-approved Meta template shows a warning, and
     `SendTest` refuses it.

### 7.4 Payments

1. **Account mode.**
   - **Use the platform account:** available only when a platform operator has
     enabled it for this partition; the platform merchant of record.
   - **Bring your own provider accounts.**
2. **Providers.** For each of pawaPay and Fincra:
   - environment `sandbox` or `live`, where live needs `checkout_live_manage`
     and re-auth;
   - credentials as `SECRET` fields:
     - pawaPay: API token, signature key id and private key PEM;
     - Fincra: secret key, public key, business id and webhook secret.
   - Then `VerifyConnection`, then `PromoteSecret`.
   - The callback URLs are shown with copy buttons.
3. **Methods and order.**
   - An `ordered_list` of the catalog methods that the enabled providers serve,
     pre-filled with the platform default order:
     1. `mobile_money` (pawaPay)
     2. `mobile_money_fincra` (Fincra mobile money)
     3. `card` (Fincra)
   - Saved by `UpdatePartitionMethods`.
   - The order is the priority checkout uses when several methods match the
     payer's country and currency.
   - **Open item:** automatic failover on provider error (pawaPay unavailable →
     Fincra) is not confirmed in checkout today. It must be verified, or added,
     before the wizard promises it.
4. **Test transaction.**
   - In sandbox, `CheckoutService.CreateTestSession(partition, method)` makes a
     minimum-amount session with the admin as payer, using provider test numbers.
   - In live, the same call uses the smallest allowed amount and is flagged for
     automatic refund through the existing refund flow.
   - Probe: the session reaches a terminal state and the callback was received.
5. **Ledger.** Read-only probe: the partition ledgers exist for each currency
   (they are created at first posting, so "will be created on first payment" is
   also green).
6. **Layaway** (optional). The billing manifest section edits the existing
   policy.

---

## 8. Delivery plan

**Sizes:** S ≈ ≤3 days, M ≈ 1-2 weeks, L ≈ 3+ weeks, for one engineer with
agents.

**Every phase:**

- is shippable on its own;
- carries tests;
- includes server-side Go changes that follow golang-patterns: setup/runtime
  split, gorm models, no locks, Trustage for schedules;
- releases each touched widget separately, per `CLAUDE.md`.

| Phase                               | Content                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Size        | Unblocks                                                                               |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------- | -------------------------------------------------------------------------------------- |
| **0. Settings safety**              | Restrict `setting_manage` for credential names. Fix the `Get` bug. Emit `SettingAudit`. Add `uniqueIndex` on refs. Audit-v2 W5 fix (operators audited). No UI                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | S           | Safe ground for everything below                                                       |
| **1. Stawi CV unblock**             | **Checkout:** `checkout_methods` property + `Get`/`UpdatePartitionMethods` + env fallback, then set Stawi CV to pawaPay → Fincra MoMo → card. **Notification + opportunities:** `extra.managed_by` guard in `SyncAll`, and the WhatsApp mapping editable via `TemplateSave`. **Opportunities:** `moderator` role + `moderation_manage`, and an alert-contacts table + RPC. **Tenancy:** `InviteByContact`. **`@stawi/admin` v0.1:** renderer with the closed component set, with manifests _bundled in the widget_ (checkout methods, templates, moderators, alert contacts), mounted in opportunities `ui/admin`. Live keys stay in SOPS (platform account) | M (≈1.5 wk) | Stawi CV payments, template names, moderators and alerts with no migration or env edit |
| **2. Registry**                     | `common/v1/admin.proto`. Frame `WithAdminRegistration`. Tenancy `service_admin_manifests` + `ListAdminManifests` + `BatchCheckPermissions` + property-prefix ownership with key-level merge. Phase 1 manifests move into their services. The widget switches to discovery. Profile widget `admin` prop                                                                                                                                                                                                                                                                                                                                                       | M           | New services appear automatically                                                      |
| **3. Secrets + payments wizard**    | `pkg/envelope` extracted from profile (fixing its default keys). `SecretVal`, `tenant_keys`, KEK from SOPS. `SetSecret`/`Promote`/`Resolve`/`Metadata`. Migrate existing plaintext rows. `VerifyConnection` in pawaPay and Fincra. Payments wizard with account mode, live switch with re-auth, `CreateTestSession`, callback probe. Confirm the checkout failover behaviour                                                                                                                                                                                                                                                                                 | L           | Partitions bring their own provider keys from the UI                                   |
| **4. Notifications wizard**         | `RouteService`. WhatsApp route properties replace `WHATSAPP_*_ROUTES`. `SendTest`, `PreviewTemplate`, `SyncWhatsAppTemplateStatus` + Trustage schedule. WhatsApp credentials through secrets                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | M           | Channels and templates without SQL or env                                              |
| **5. Authentication wizard**        | `auth_login_methods` property + RPC (env as ceiling). Retire `AUTH_PHONE_LOGIN_DISABLED_PARTITIONS`. OIDC client step. Phone-availability probe. Merge login branding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | M           | Login config per partition                                                             |
| **6. Partition journey + platform** | Journey assembly and the onboarding checklist. Service-account grant requests from manifest `requires` + `PatchServiceAccountGrants`. "Register service" platform section. Bring-your-own SMTP. Remove retired env vars and the parsers that fall back to them                                                                                                                                                                                                                                                                                                                                                                                               | M           | New partition or service with no migration at all                                      |
| **7. (Optional) Thesa adapter**     | Translate manifests to Thesa BFF descriptors for a Flutter renderer                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | M           | Native admin, if ever needed                                                           |

### 8.1 Risks

1. **Credential exposure through today's settings** (high, existing). Members
   can read plaintext credentials now. Phase 0 limits who can write them and
   Phase 3 encrypts them. Until Phase 3, no UI writes credentials, and live keys
   stay in SOPS.
2. **The manifest language grows into a programming language.** Mitigations: a
   closed component set, the `custom` web-component escape hatch, and
   registration-time validation of every binding against registered procedures
   and permissions.
3. **Lost updates on partition properties.** The current map replace can drop a
   concurrent write; key-level merge with optimistic `Version` fixes it (Phase 2,
   and earlier for checkout's own key in Phase 1 by read-modify-write with a
   version check).
4. **Env and runtime both look authoritative during cutover.** One precedence
   rule (§5.3), a fallback counter, and env removal after one quiet release.
5. **Meta Graph reachability.** It depends on the WARP egress; status sync
   degrades to "unknown", never blocks sends that worked before.
6. **Partial onboarding.** Idempotent steps and probes; no step leaves a broken
   configuration.
7. **Operator lock-out.** Root bootstrap stays in code (§5.2).
   `ACCESS_BOOTSTRAP_GRANTS` remains the break-glass path.

### 8.2 What will fail first in production

1. **Stale caches after a write.** Checkout and login cache `GetPartition`, and
   the notification resolver caches credentials for 5 minutes. An admin changes
   methods and sees no effect. Mitigations:
   - publish `partition.properties.changed` and `setting.secret.changed` events
     so caches evict;
   - the wizard's probe reads through the consuming service, not tenancy, so
     "saved" is only shown as "active" once the consumer sees it.
2. **Template re-sync overwriting admin edits.** `SyncAll(replace=true)` runs on
   every opportunities setup Job. The `managed_by` guard ships in Phase 1 before
   any template is editable, with a test that an admin-edited template survives a
   sync.
3. **Verification false negatives.** Provider sandboxes are flaky, so a good
   key fails verification. `pending` is kept and can be retried. An operator can
   promote with an explicit override reason, which is audited and needs
   re-auth.

---

## 9. Open questions for the owner

1. Should partitions be able to use the **platform (house) payment account**, or
   only their own keys? This decides whether account mode is operator-only.
2. **Live test transaction.** Is auto-refunding a minimum live charge
   acceptable, or should live be enabled without a test charge?
3. **Moderators.** Is a separate `moderator` role right, or should moderation be
   part of `admin`?
4. **KEK custody.** SOPS (age) now. Is a managed KMS wanted later?
5. Should **Thesa** remain the long-term home for back-office (commerce,
   manufacturing) while this widget covers configuration, or should both
   converge on manifests?
