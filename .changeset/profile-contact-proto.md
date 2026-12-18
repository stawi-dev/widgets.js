---
"@stawi/profile": patch
---

Contact calls now match the deployed profile.v1 proto: AddContact sends
`{ id, contact }`, RemoveContact `{ id }`, CheckVerification `{ id, code }`,
and CreateContactVerification sends the required `id` (a new verification id)
with `contactId`. GetById no longer sends an Idempotency-Key. A wrong code is
reported instead of marking the contact verified, and failed contact actions
show a plain message (a 403 reads "not available yet") in en, sw, fr and ar.
