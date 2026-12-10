---
"yugajs": minor
---

A new `parse-format` plugin, `yugajs/plugin/parse-format`: `yuga.parseFormat(text, options?)` guesses the format of a date string, moment-parseformat's `parseFormat` (`yuga.parseFormat("Thursday, February 6th, 2014 9:20pm")` is `"dddd, MMMM Do, YYYY h:mma"`). The format is made of core's tokens, so `yuga(text, format).format(format)` gives the text back with `yugajs/extension/custom-parse-format`. It reads the month, weekday and meridiem names of a locale (`options.locale`, the global one by default) and its ordinals, and takes the order of ambiguous numeric dates (`"03/04/2024"`) from `options.preferredOrder`, the locale's own by default (`Intl.DateTimeFormat#formatToParts`) instead of moment-parseformat's US order. Other words are literals in brackets, and `undefined` is returned when nothing in the string is date-like.
