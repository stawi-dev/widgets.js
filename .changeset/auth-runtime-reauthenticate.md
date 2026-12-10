---
"@stawi/auth-runtime": minor
---

Step-up sign-in for actions that need a recent login.

`reauthenticate({ maxAge })` runs the usual sign-in redirect with
`prompt=login` and `max_age` (seconds, default 300), so the IdP asks for the
user's credentials again even while it holds a session. Being a redirect, it
never resolves on the page that called it. The callback page's
`completeRedirect()` stores the fresh tokens in place of the old ones and
returns the user to the page they were on; it refuses them with
`REAUTH_REJECTED`, keeping the old session, when they belong to another user
or their login is older than the request.

`getAuthTime()` returns the `auth_time` claim (unix seconds) of the access
token in memory. `getLoginAge()` returns the seconds since that login on the
server's clock (`iat - auth_time` plus the time since the token arrived), so
a device clock that is off does not skew it.
