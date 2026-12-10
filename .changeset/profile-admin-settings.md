---
"@stawi/profile": minor
---

Add an optional `adminPanel` callback. When it is set, the profile menu shows
an "Admin settings" item to owners, admins and platform operators
(`internal`). Clicking it closes the menu and calls the host's function, for
example `() => admin.open()` for a `@stawi/admin` panel. The profile widget
does not depend on `@stawi/admin`. The item replaces the `adminPanelUrl` link
when both are set, and platform operators now see that link too.
