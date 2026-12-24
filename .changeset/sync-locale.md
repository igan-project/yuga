---
"yugajs": minor
---

Every engine can print the same, CLDR text with opt-in **locale packs** (#444, #586): month and weekday names, date templates, day periods, relative time, duration text, date ranges and rule descriptions. Everything works without them, in every locale: the text is then the engine's own, and engines differ (Safari's Apple data, older ICU). A pack is a fix for that, and an app pays only for the ones it imports.

`yuga.locale(pack)` returns a factory that has the pack and whose locale is its tag:

```ts
import { yuga as base } from "yugajs";
import { format } from "yugajs/addons";
import fr from "yugajs/locale/fr";

const yuga = base.with(format).locale(fr);

yuga("2024-05-15").format("dddd D MMMM"); // "mercredi 15 mai"
```

- `yugajs/locale/<tag>` holds every pack of a tag. `yuga.locale(await import("yugajs/locale/fr"))` loads it lazily, the app chooses its own split points.
- One kind at a time, `yugajs/locale/<kind>/<tag>` (`words`, `duration`, `range` for `formatRange` of intervals, `recurrence` for `humanize()` of rules), passed as an array: `yuga.locale("fr", [frRange, frRecurrence])`.
- Packs belong to factories and are inherited through `with`, `locale`, `tz.default` and `chronology`. A pack for an addon the factory doesn't have is ignored, nothing throws.
- `yuga("2024-05-15").locale("fr")` uses its factory's packs; in development it warns once when that factory has none for a language that has them.
- A pack also serves the other tags of its locale: an alias (`iw` for `he`) and a language with its default script or region written out (`az-Latn`, `ru-RU`). A tag with packs of its own uses those (`es`, `es-ES`), and a region that differs (`de-AT`, `ar-EG`) keeps the engine's text. A tag with a Unicode extension (`ru-u-nu-latn`) uses the packs of the tag without it. Where the extension changes the text, the engine writes it: names holding digits and, unless it's `latn`, date ranges under `nu`; templates and date ranges with an hour under `hc`.
- A pack also serves the tags it lists in `serves`: `pt-PT`'s names are `pt-AO`'s, `en-001`'s are `en-AU`'s, and an engine without such a region's data formats it as that parent. A hand-written pack of a parent serves a child only when it lists it.
- Names and templates you register with `yuga.define` under a name (`he`) win over a pack's for that name (not for `he-u-nu-latn`), before or after the factory is used. With a partial locale the rest still comes from the pack, each of `formats` on its own, except what is read from a name you registered (`dd`, month names in a date).
