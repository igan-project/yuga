---
"yugajs": patch
---

At most 512 tags are built into locales out of `Intl`: every valid BCP 47 tag is a locale, private-use ones too (`en-x-u123`), so an application that passed tags from its users to `locale()` registered every one of them. Another tag is unknown after that, the same as an invalid one. Locales registered with an object aren't limited, and a registered name always resolves.
