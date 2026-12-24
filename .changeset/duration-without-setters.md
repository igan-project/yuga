---
"yugajs": minor
---

Breaking: `duration` no longer installs `yugajs/addons/setters`, and neither do `durationFormat`, `interval` and `preciseDiff`, which got it through `duration`. Without another addon that installs it (`weeks`, `round`, `periods`, `inputs`, `recurrence`, `recurrenceConflicts`), a factory with these addons has no `date.set()`, no setter form of the unit methods (`date.month(3)`, `date.hour(5)`, `millisecond`, `second`, `minute`, `day`, `date`, `quarter`, `year`) and no setter form of `utcOffset(offset)`, in its types too. The getters stay, so in JavaScript without types `date.month(3)` doesn't fail: it ignores the argument and returns the month, where it returned a new date before.

If you call them, add the addon: `yuga.with(duration, setters)`. The codemod already adds `setters` to every factory it writes.
