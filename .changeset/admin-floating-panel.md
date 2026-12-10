---
"@stawi/admin": minor
---

Floating settings panel. `mode: "panel"` (or `data-mode="panel"`) shows the
console as a modal settings dialog with a section nav: General, Members &
permissions, Authentication, Payments, Notifications and Other settings. It
goes full screen with a drill-in list on phones. Open it with
`handle.open(section?)`, `data-open-selector`, or the `#stawi-admin[/<section>]`
hash; close it with `handle.close()`, Escape, the backdrop or the close button.
Wizards land in the section their manifest's `section` names, falling back by
service, then to Other settings. The inline console stays the default.

Wizard cards with no steps no longer say "0 steps", in the inline Setup list
too.
