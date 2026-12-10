---
"@stawi/admin": patch
---

After `unmount()` the mount handle is inert: `open()` and `close()` do nothing,
`isOpen()` is false and a second `unmount()` does nothing. The README notes
that notices already queued when `unmount()` runs are still delivered.
