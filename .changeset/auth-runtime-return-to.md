---
"@stawi/auth-runtime": patch
---

Safer `returnTo`. `completeRedirect()` now only hands back a same-origin
path: anything else stored before sign-in — another origin, a
protocol-relative `//host` or `/\host`, `javascript:`, or a percent-encoded
slash variant — becomes "/", so a host navigating to it cannot be sent off
site. The same check runs when the value is stored. `returnTo` now also
keeps the page's hash, so a host that navigates back restores hash-driven
views such as the admin panel.
