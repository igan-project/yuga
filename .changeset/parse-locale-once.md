---
"yugajs": patch
---

Faster parsing of formats with several names of a locale (`dddd D MMMM YYYY hh:mm A`): `custom-parse-format` resolves the locale once per string instead of once per name, about 5% faster with three names.
