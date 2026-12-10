---
"@stawi/auth-runtime": minor
---

Step-up sign-in for actions that need a recent login.

`reauthenticate({ maxAge })` runs the usual sign-in redirect with
`prompt=login` and `max_age` (seconds, default 300), so the IdP asks for the
user's credentials again even while it holds a session. The callback page's
`completeRedirect()` stores the fresh tokens in place of the old ones and
returns the user to the page they were on. `getAuthTime()` returns the
`auth_time` claim (unix seconds) of the access token in memory, or
`undefined` when there is none.
