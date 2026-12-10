---
"@stawi/auth-runtime": patch
---

`returnTo` now keeps the page's hash as well as its path and query, so a
host that navigates back to it after sign-in restores hash-driven views such
as the admin panel.
