---
"yugajs": minor
---

Calendar files with Windows time zone names, as Outlook and Exchange write them (`DTSTART;TZID=Pacific Standard Time:…`), can be read: `yuga.define({ zones: windows })` with `import windows from "yugajs/zones/windows"`, on a factory with the `recurrence` addon. `zones` also takes an app's own names (`{ "Head Office": "Europe/Paris" }`). A rule keeps the IANA name, so `toString()` writes that.
