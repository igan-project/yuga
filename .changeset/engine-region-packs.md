---
"yugajs": patch
---

The engine comparison holds every tag with a pack to CLDR's text for every API (#444), and the differences it found are closed with new opt-in word packs: `en-150` (and `en-CH`, `en-DK`, `en-FI`, `en-ID`, `en-SE`) write CLDR's dates and times in Safari's data, `ar-IL` and `ar-KM` its date and time connector, `ar-JO` and `ar-LB` their month names, `es-CO` its in-date month abbreviations, `so-KE` its month names and `sv-AX` its short date. Without a pack everything still works and prints the engine's own text.
