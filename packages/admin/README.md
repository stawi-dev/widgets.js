# @stawi/admin

The Stawi platform admin console as an embeddable widget. It renders inside its
own shadow DOM, signs every request with `@stawi/auth-runtime`, and talks to the
platform services over Connect JSON through the API gateway.

This release has the shell and **Users & roles**:

- list who has access to a partition and their roles;
- invite someone by email or phone number with one or more roles;
- change a person's roles, or remove their access;
- "What can each role do?": the services and permissions each role grants.

The **Setup** section is a placeholder for the service-published setup wizards
(`ListAdminManifests`), which come in a later release.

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
