---
"@stawi/admin": minor
---

Fresh login for sensitive actions. Actions and saves marked `reauth`, and
granting or removing the Owner role, now ask the user to sign in again when
their login is more than 5 minutes old (by the token's `auth_time`), using
the auth runtime's `reauthenticate({ maxAge: 300 })`. A write the server
rejects with "fresh login required" signs in again and is retried once. The
inline "Sign in again" prompt replaces the confirmation-only dialog.
