# @stawi/admin

The Stawi platform admin console as an embeddable widget. It renders inside its
own shadow DOM, signs every request with `@stawi/auth-runtime`, and talks to the
platform services over Connect JSON through the API gateway.

This release has the shell and **Users & roles**:

- list who has access to a partition and their roles;
- invite someone by email or phone number with one or more roles;
- change a person's roles, or remove their access;
- "What can each role do?": the services and permissions each role grants.

**Setup** is the onboarding checklist. It shows every wizard the services
publish (tenancy `ListAdminManifests`), grouped by service, each with its live
check state (Complete, Needs setup, Error). A wizard opens as a stepper; each
step loads its current values, validates with the manifest's rules, saves, and
re-runs the wizard's check. See [Setup wizards](#setup-wizards).

Platform operators (tokens carrying the `internal` role) get a partition
picker. Everyone else is pinned to the partition in their token.

## Script tag

```html
<script
  src="https://cdn.stawi.org/admin/0.0.1/admin.iife.js"
  integrity="sha384-…"
  crossorigin="anonymous"
  data-api-base-url="https://api.stawi.org"
  data-installation-id="YOUR_INSTALLATION_ID"
  data-idp-base-url="https://accounts.stawi.org"
  data-theme="auto"
  data-locale="en"
></script>
```

Pin an exact version and use Subresource Integrity: the console manages access.

| Attribute                   | Required | Meaning                                                                     |
| --------------------------- | -------- | --------------------------------------------------------------------------- |
| `data-api-base-url`         | yes      | API gateway base. Tenancy is `<base>/tenancy`, profile is `<base>/profile`. |
| `data-installation-id`      | yes\*    | OAuth installation; also the client id unless `data-client-id` is set.      |
| `data-client-id`            | no       | OAuth client id, when it differs from the installation id.                  |
| `data-idp-base-url`         | no       | Identity provider base URL.                                                 |
| `data-logout-redirect-uri`  | no       | Where to land after sign-out.                                               |
| `data-theme`                | no       | `light`, `dark` or `auto` (default, follows the OS).                        |
| `data-locale`               | no       | `en` (default) or `sw`.                                                     |
| `data-partition-id`         | no       | Starting partition for platform operators. Ignored for everyone else.       |
| `data-sign-in-url`          | no       | Sign-in address shown to invited people. Defaults to the page's origin.     |
| `data-tenancy-api-base-url` | no       | Overrides `<base>/tenancy`.                                                 |
| `data-profile-api-base-url` | no       | Overrides `<base>/profile`.                                                 |
| `data-target`               | no       | CSS selector of the element to mount into. Defaults to `<body>`.            |
| `data-tokens`               | no       | JSON design tokens (see Theming).                                           |
| `data-css`                  | no       | Extra CSS appended inside the shadow root.                                  |

\* Not needed when you mount programmatically with your own runtime.

A script tag with no `data-*` attributes does nothing on load; call
`window.StawiAdmin.mount(...)` yourself.

## Programmatic mount

```ts
import { mount } from "@stawi/admin";

const handle = mount({
  runtime, // share the host's AuthRuntime, like @stawi/identity
  target: document.getElementById("admin")!,
  apiBaseUrl: "https://api.stawi.org",
  locale: "sw",
});

handle.version; // "0.0.1"
handle.getAuthState(); // "authenticated" | …
handle.unmount(); // a runtime you passed in is left alive
```

`mount(options)` takes everything the script tag does, in camelCase
(`apiBaseUrl`, `installationId`, `clientId`, `idpBaseUrl`,
`logoutRedirectUri`, `theme`, `locale`, `partitionId`, `signInUrl`,
`tenancyApiBaseUrl`, `profileApiBaseUrl`, `tokens`, `css`), plus `target` and
`runtime`. Without `runtime` it builds one from `installationId` / `clientId`
and destroys it on `unmount()`.

React hosts that manage their own shadow root or styles can render
`<AdminRoot runtime apiBaseUrl … />` and inject `adminStyles` themselves.

## Floating panel

`mode: "panel"` turns the console into a floating settings dialog, like
claude.ai's settings: a section nav on the left and the chosen section on the
right, full screen with a drill-in list on phones. It is a modal dialog: it
traps focus, closes on Escape, the backdrop or the close button, and hands
focus back to whatever opened it. The default mode stays the inline console.

Sections, in order, with their ids:

| Id               | Section               | Holds                               |
| ---------------- | --------------------- | ----------------------------------- |
| `general`        | General               | Partition details, branding, locale |
| `members`        | Members & permissions | People, roles and the role guide    |
| `authentication` | Authentication        | Sign-in settings                    |
| `payments`       | Payments              | Payment channels                    |
| `notifications`  | Notifications         | Notification channels and templates |
| `other`          | Other settings        | Everything else                     |

A section with nothing in it says "Nothing to configure here yet."

### Script tag

```html
<a href="#stawi-admin" class="admin-link">Settings</a>
<a href="#stawi-admin/payments">Payment settings</a>
<button class="admin-link" data-admin-section="members">Team</button>

<script
  src="https://cdn.jsdelivr.net/npm/@stawi/admin/dist/admin.iife.js"
  data-api-base-url="https://api.stawi.org"
  data-installation-id="YOUR_INSTALLATION_ID"
  data-mode="panel"
  data-open-selector=".admin-link"
></script>
```

- `data-open-selector`: a click on any matching element opens the panel, at
  the section its `data-admin-section` names.
- The URL hash `#stawi-admin` or `#stawi-admin/<section>` opens it, on load
  and whenever the hash changes.
- While the panel is open, the hash follows the section, so a reload, a
  sign-in round trip or Back/Forward reopens it where it was. Closing removes
  that hash, and moving to another hash closes the panel.
- This only happens when the page's hash was empty (or already ours) when the
  panel opened. A host that routes by hash (`#/dashboard`) keeps its hash
  untouched; there the panel opens from `open()` and `data-open-selector`, and
  deep links and sign-in restore do not apply.

### Keyboard

- Escape closes the panel, except when pressed in a text field, a select or
  another editable control (it keeps its usual meaning there), inside a
  `[data-no-escape]` region, or while a dialog inside the panel is open
  (Escape closes that dialog).
- With a wizard open, Escape and the Back button return to the section's
  list, asking first if something typed would be lost.

### Programmatic

```ts
const admin = mount({ runtime, apiBaseUrl, mode: "panel" });

admin.open(); // at the section list on phones, General elsewhere
admin.open("payments"); // straight to a section
admin.isOpen(); // true
admin.close();
```

`onOpenChange` hears every open and close, however it happens (the handle,
Escape, the backdrop, the close button, a hash link). On close the panel's
`#stawi-admin…` hash is already gone from the URL, so a page that routes on
the hash can act on it straight away:

```ts
mount({
  runtime,
  apiBaseUrl,
  mode: "panel",
  onOpenChange: (open) => {
    if (!open) rerunMyRouteGuards();
  },
});
```

`unmount()` closes an open panel first, so the last call is always `false`.
Notices already queued when `unmount()` runs (say, a panel opened by its
hash and closed again before the first microtask) are still delivered after
it, in order; nothing new is reported after it. The handle is inert after
`unmount()`: `open()` and `close()` do nothing, `isOpen()` is `false` and a
second `unmount()` does nothing.
A panel opened by its hash while `mount()` runs is reported just after
`mount()` returns, so the callback can use the handle. It is not called for
section changes. In the inline mode `open()` and
`close()` do nothing, `isOpen()` is always true and `onOpenChange` is never
called. React hosts can render `<AdminRoot mode="panel" section onSectionChange
onClose … />` while the panel is open.

### Who sees what

Partition owners and admins, and platform operators (who also get the
partition picker), see every section. Anyone else sees what the inline console
showed them: Members & permissions, plus only the sections holding a wizard
the server let them use. The server still filters every manifest by
permission, as before.

### Which section a wizard lands in

A wizard declares its section with `section` on `common.v1.Wizard` (any case):
`general`, `members`, `authentication`, `payments`, `notifications` or
`other`. A service can move a wizard by changing its manifest; no widget
release is needed. Wizards without the field, or with a value the widget does
not know, fall back by service: tenancy goes to General, payment and checkout
to Payments, notification to Notifications, and authentication to
Authentication. Anything else lands in Other settings.

## Theming

The console uses the same `--aiw-*` tokens as `@stawi/profile` and
`@stawi/identity`, so one token object themes all of them:

```ts
mount({
  runtime,
  apiBaseUrl,
  tokens: {
    colorPrimary: "#0b6e4f",
    radius: "10px",
    dark: { colorPrimary: "#5fd3a6" },
  },
});
```

Token values are validated; anything that could break out of a CSS
declaration is dropped.

## Setup wizards

Wizards come from each service's admin manifest (design §3). The console holds
no domain knowledge; it follows these rules:

- **Address.** A manifest procedure is called at
  `<apiBaseUrl><audiencePath><procedure>`, e.g.
  `https://api.stawi.org/tenancy/tenancy.v1.TenancyService/GetPartition`.
- **Partition binding.** Loads, checks and actions send exactly one key:
  `{id}` for procedures ending in `/GetPartition` or `/UpdatePartition`, and
  `{partitionId}` for everything else.
- **Load.** A response's `data` object (or the response itself) supplies the
  values, read at each field's dot path.
- **Save.** For `UpdatePartition` the request is `id`, `name`, `description`
  and `version` from the load, plus the step's fields. A cleared `name` or
  `description` is sent as `""`, not as the old value. `properties.*` fields
  are sent as a partial map, because tenancy merges properties and validates
  only the keys sent. A cleared property that was stored is sent as `null`,
  which removes it. Other procedures get the partition binding, the step's
  fields, and `id` and `version` when the load returned them.
- **After a save.** If the response has a `data` object, that becomes the
  form's state. Otherwise (e.g. `{"success": true}`) the step reloads.
- **Conflicts.** An `aborted` answer shows "Someone else changed this; reload."
  with a Reload button.
- **Errors.** `invalid_argument` errors are shown against the fields they name.
- **Secrets.** `SECRET` fields are write-only. They are never prefilled, show
  only Set or Not set, are sent only when typed, and are cleared after every
  save attempt, successful or not.
- **Schema versions.** A manifest with a `schemaVersion` newer than this build
  supports (`SUPPORTED_SCHEMA_VERSION`, 1) is not rendered; the console asks
  for an updated admin instead.
- **Platform wizards.** `PLATFORM` wizards are shown only to platform
  operators.
- **Re-authentication (fresh login).** Sensitive calls need a sign-in from
  the last 5 minutes, which the services check against the token's
  `auth_time`. The login's age comes from `runtime.getLoginAge()`, measured
  on the server's clock, so a wrong device clock neither loops the prompt
  nor lets an old login through.
  - **Before the form.** The auth runtime signs in by full-page redirect,
    which loses whatever is on screen, so the widget asks first: a step with
    a `SECRET` field or a save or action marked `reauth` shows "Sign in again
    to continue" in place of its form (and does not load) until the login is
    fresh. In Users & roles the same prompt replaces the form as soon as an
    Owner change is ticked (granting or removing Owner, inviting an owner;
    Cancel puts the box back), and when removing an owner.
  - **At submit (safety net).** A `reauth` action or save, a save carrying a
    typed secret, and an Owner change are checked again when sent, in case
    the login aged while the form was open. One prompt is open at a time; a
    newer one declines the older.
  - **Server refusal.** Any write the server rejects with `unauthenticated`
    and a message starting "fresh login required" shows the prompt, signs in
    again and retries the call once. A second rejection is shown as an error.
  - After the redirect the browser returns to the host page signed in; the
    console starts from its first view and the user reopens the step. A
    runtime whose `reauthenticate()` resolves in place continues directly.
  - The host's auth runtime must be `@stawi/auth-runtime` with
    `reauthenticate()` and `getLoginAge()`.

### For manifest authors

- A generic save request (any save procedure except tenancy's
  `UpdatePartition`) must accept `partitionId`, and `id` and `version` when
  the load returns them. Connect JSON rejects unknown fields, so a save
  request type without them will fail.
- Loads, checks and actions receive only `{partitionId}` (or `{id}` for
  `/GetPartition` and `/UpdatePartition`), so their request types must accept
  that key.
- Return the saved state as `data` from a save to avoid a reload round trip.
- `schemaVersion` must be an integer from 1 to the console's
  `SUPPORTED_SCHEMA_VERSION`; anything else is not rendered.

## What the server enforces

The widget's hiding is a convenience, not security: tenancy checks every call.
The console turns the server's refusals into plain messages, for example "A
partition must keep at least one owner." when the last owner would be removed.
Only owners and platform operators can tick the Owner role.

## Development

```sh
pnpm --filter @stawi/admin test
pnpm --filter @stawi/admin lint
pnpm --filter @stawi/admin build   # dist/index.{js,mjs,d.ts} and dist/admin.iife.js
```
