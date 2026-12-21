---
"yugajs": minor
---

`with` types any number of entries exactly: a list of addons and `[addon, config]` tuples gives the factory's type with every addon, with no cap at 8 entries, and a config is checked against its addon. In development, `augment` warns once when factories made before it was installed exist, as it doesn't reach them. The methods that take another interval, rule or duration (`overlaps`, `union`, `conflicts`, `add` and the others) accept one of any factory in their types.
