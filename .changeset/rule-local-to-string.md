---
"yugajs": patch
---

A rule in the system's zone reads back as the same rule when a default time zone is set: `toString()` then adds `X-YUGA-LOCAL:TRUE`, and its floating times stay in the system's zone. Before, they were read in the default zone.
