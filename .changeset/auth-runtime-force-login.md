---
"@stawi/auth-runtime": minor
---

`forceLogin()` starts a full-page sign-in with `prompt=login` so the IdP asks
for an account even when it still holds a session. It skips FedCM and, unlike
`reauthenticate()`, has no step-up check on the callback: whichever user signs
in replaces the stored session, which is what a post-logout or switch-account
flow needs.
