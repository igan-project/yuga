---
"@yugajs/codemod": patch
---

Running the codemod on a project folder leaves dot folders and ignored build output (`dist`, `build`, `coverage`; outside a git work tree all folders of these names) alone, and a later run adds to the module an earlier one wrote in the folder of the files that import it, or above, instead of writing a second. On dates it recognizes it adds a TODO for `"date"` as a unit of `add`, `subtract` and `diff`, and for `Q` and `Do` in a literal format where Day.js prints something else.
