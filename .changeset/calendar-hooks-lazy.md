---
"yugajs": patch
---

Core's hooks for `yugajs/extension/calendar-systems` are smaller and an instance's calendar is decided in one place (the extension's `yuga.$.calendar.id`, asked of the locale name). An instance builds its fields in another calendar when they are first read, not when it is created, so instances in the ISO calendar pay nothing for the extension, and `locale()` keeps the fields of an ISO instance. `diff` between instances of different locales converts the other one.
