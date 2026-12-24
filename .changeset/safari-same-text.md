---
"yugajs": patch
---

<!-- cspell:words ranaku -->

Results are the same across engines in more places, with no pack needed (#444):

- With a pack, an engine without a region's data writes its CLDR parent's text rather than the language's: older ICU data wrote the English of Europe (`en-FR`, `en-CZ`) as `en-US` does. A pack lists the other tags it is for in `serves`, a hand-written pack is used for a child of its locale (`en-AU` for `en-001`) when it lists it.
- Bengali, Marathi and Urdu of India write their own digits, and Swiss French writes its decimal comma in `format` and in `toLocaleString` of durations.
- `diff` of the Chinese and Dangi calendars at the ends of the range of dates is a finite number in Safari, it was `NaN`.
- A relative time or a duration without a suffix keeps the order of the number and the unit that the engine gives (Hausa wrote `" 14ranaku"` and now writes `"ranaku 14"`, the same for Swahili, Yoruba and other languages that write the unit first).
- `toLocaleString` of durations no longer has the isolate characters Apple adds.
