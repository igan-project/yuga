---
"yugajs": patch
---

Date ranges print CLDR's text in every engine: the range packs come from the generator and cover every option set (`E4M4d1`, `y1M4`, `M3d1`, `H2m2` too), the thin spaces around the dash are resolved for region variants (`nl-NL`, `de-AT`) and `es-BR`, `es-CU`, `pt-CH`, `pt-MO` and `pt-MZ` have packs of their own.
