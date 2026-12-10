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
