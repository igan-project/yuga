---
"yugajs": patch
---

`formatRange` writes CLDR's thin spaces around the dash for the options no range pack covers (a time zone name, an era, a day period, fractional seconds, a style with an hour cycle, a calendar other than the locale's own) in the engines whose data has plain ones.
