---
"yugajs": patch
---

A negative duration keeps the direction mark before its minus in the words of a locale pack (Arabic, Urdu), so right-to-left text doesn't move the minus to the other side of the number. On Safari, a short Hebrew duration (`style: "narrow"`) that starts with a negative two keeps its minus too.
