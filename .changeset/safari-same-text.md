---
"yugajs": patch
---

Results are the same across engines in more places, with no pack needed:

- Bengali, Marathi and Urdu of India write their own digits, and Swiss French writes its decimal comma in `format` and in `toLocaleString` of durations.
- `diff` of the Chinese and Dangi calendars at the ends of the range of dates is a finite number in Safari, it was `NaN`.
- A relative time or a duration without a suffix keeps the order of the number and the unit that the engine gives (Hausa wrote `" 14ranaku"` and now writes `"ranaku 14"`, the same for Swahili, Yoruba and other languages that write the unit first).
- `toLocaleString` of durations no longer has the isolate characters Apple adds.
- Korean long dates have the unpadded month CLDR writes (`2024년 5월 15일`, it was `2024년 05 15일`).
