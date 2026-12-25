---
"yugajs": patch
---

A factory shared by a package compiled to declarations keeps its addons' types in the apps that use it, with no extra import in the package. A key that an addon's config doesn't have, as in `yuga.with([businessDays, { weekend: [6, 7] }])`, is now reported by its name.
