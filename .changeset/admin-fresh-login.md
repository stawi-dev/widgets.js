---
"@stawi/admin": minor
---

Fresh login for sensitive actions. Because sign-in is a redirect that loses
what is on screen, the console asks for a fresh sign-in before showing a
sensitive form: a step with a secret field or a `reauth` save or action, an
Owner change in the role or invite dialog, and removing an owner. Sends are
checked again (a `reauth` call, a save with a typed secret, an Owner change),
and a write the server rejects with "fresh login required" signs in again and
is retried once. The login's age is measured on the server's clock. The
inline "Sign in again" prompt replaces the confirmation-only dialog.
