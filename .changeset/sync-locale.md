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
- A pack also serves the other tags of its locale: an alias (`iw` for `he`) and a language with its default script or region written out (`az-Latn`, `ru-RU`). A tag with packs of its own uses those (`es`, `es-ES`), and a region that differs (`de-AT`, `ar-EG`) keeps the engine's text. A tag with a Unicode extension (`ru-u-nu-latn`) uses the packs of the tag without it, and keeps the digits, calendar and hour cycle it asks for: the engine writes the names that hold digits and the date ranges under another digit system (`nu`, ranges only when it isn't `latn`), and the templates and date ranges that show an hour under another hour cycle (`hc`).
- Names and templates you register with `yuga.define` under a name (`he`) win over a pack's for that name, not for its other tags (`he-u-nu-latn`), whether you register them before or after the factory is used. The rest still comes from the pack, each template on its own, and what is read from a name you registered follows yours (`dd` from your `weekdaysShort`), not the pack's.
