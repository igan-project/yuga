---
"yugajs": patch
---

fix(interval): a part of `yuga.interval.xor` takes the time zone and locale of the interval it starts with, not those of one that has just ended (two overlapping intervals in different zones gave the second part the first's zone). An ISO interval string with an RFC 9557 annotation (`2024-05-15T10:00:00+09:00[Japan]/12:00`, `.../12:00+09:00[Japan]`, `[Europe/Paris]/[Europe/Paris]`, which needs the `iso` extension) is read correctly: a short end takes the start's offset, the offset goes before the end's annotation, and a `/` inside an annotation does not split the interval.
