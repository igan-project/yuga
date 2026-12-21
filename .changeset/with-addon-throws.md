---
"yugajs": minor
---

An addon that throws when it's installed now throws to the caller of `with`, and the factory it was called on is left as it was. Before, `with` left it out, warned in development and returned the factory without it.
