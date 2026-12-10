---
"@stawi/admin": patch
---

Panel mode: `mount({ onOpenChange })` is called with `true` when the panel
opens and `false` when it closes, whichever way (the handle, Escape, the
backdrop, the close button, a hash link). On close the panel's URL hash is
already gone, so hosts that route on the hash can act at once. Hosts no longer
need to watch the widget's shadow root to notice a close.
