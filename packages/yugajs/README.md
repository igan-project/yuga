<a href="https://yuga.igan.dev"><img src="https://raw.githubusercontent.com/igan-project/atmospherics/main/brand/banners/yuga.png" alt="yuga: a modern date and time API on Temporal" width="100%"></a>

<p align="center">
  <a href="https://yuga.igan.dev"><b>DOCS</b></a>
  &nbsp;&nbsp;&nbsp;
  <a href="https://vitest.igan.dev/yuga/"><b>METRICS</b></a>
  &nbsp;&nbsp;&nbsp;
  <a href="https://www.npmjs.com/package/yugajs"><b>NPM</b></a>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/yugajs"><img src="https://img.shields.io/npm/v/yugajs" alt="npm version"></a>
  <a href="https://app.circleci.com/pipelines/github/igan-project/yuga"><img src="https://img.shields.io/circleci/build/github/igan-project/yuga/main" alt="CI"></a>
  <a href="https://app.codecov.io/gh/igan-project/yuga"><img src="https://img.shields.io/codecov/c/github/igan-project/yuga" alt="coverage"></a>
  <a href="LICENSE"><img src="https://img.shields.io/npm/l/yugajs" alt="MIT license"></a>
</p>

yuga is a modern date and time API on the native [`Temporal`](https://tc39.es/proposal-temporal/) API, drawing on [Day.js](https://day.js.org), [Luxon](https://moment.github.io/luxon/), [date-fns](https://date-fns.org) and [rrule](https://github.com/jkbrzt/rrule), with time zones built in and every `Intl` locale through the `locales` addon. Its calls are Day.js-compatible, so most Day.js code moves over with few changes (the [differences](https://yuga.igan.dev/about/dayjs-parity/) are documented), and the [codemod](packages/codemod/README.md) writes the factory with the addons for Day.js's API. Core keeps only the engine, every other part is an addon you install. Immutable, ESM only.

Choosing between [Day.js alternatives](https://yuga.igan.dev/about/dayjs-alternatives/)? That page runs the same task in Temporal, Luxon, date-fns and yuga, and says when to stay with Day.js.

```sh
pnpm add yugajs
```

```ts
import { yuga as base } from "yugajs";
import { format } from "yugajs/addons";
import fr from "yugajs/locale/fr"; // the French packs, imported by the app

// Core is the engine (zones, ISO parsing, add, getters). `format`, `startOf`, `diff` and the rest
// of Day.js's API are addons: `base.with(...)` makes a factory with the ones you use.
const yuga = base.with(format);

yuga("2024-01-31").or(null)?.add(1, "month").format("dddd, MMMM D"); // "Thursday, February 29"
yuga().tz("Asia/Tokyo").locale("fr").format("dddd D MMMM, HH:mm");

// Factories are immutable too: these return a new factory (`locale` is synchronous, it takes the packs the app imports), nothing is set globally.
const paris = yuga.locale(fr).tz.default("Europe/Paris");
paris("2024-05-15T12:00Z").or(null)?.format("dddd D MMMM, HH:mm"); // "mercredi 15 mai, 14:00"
```

Reading may fail, and TypeScript knows it: text, numbers and `Date`s give `Yuga | Yuga.Invalid`. Check before you use it.

```ts
const input: string = "2024-05-15"; // typed by the user, say
const due = yuga(input);

due.or(null)?.format("D MMMM") ?? "No date"; // or() gives the date, or your fallback

if (due.isValid()) {
  due.add(1, "day"); // a valid date from here on
} else {
  due.reason; // "unreadable", "unknown-zone", "unknown-calendar" or "out-of-range"
}

yuga().add(1, "day"); // valid, no check needed
```

A calculation with a number written in the code (`add(1, "day")`, `set("hour", 9)`) gives a valid value. With a `number` variable it may be invalid, so walk over days with an interval of `yugajs/addons/interval`, not with a counter.

```ts
const monday = yuga("2024-05-13T00:00:00");

if (monday.isValid()) {
  for (let i = 0; i < 7; i++) monday.add(i, "day").or(null)?.format("ddd"); // may be invalid

  const week = yuga.with(interval).interval({ start: monday, duration: { days: 7 } });

  for (const day of week.iterate(1, "day")) day.format("ddd"); // "Mon" to "Sun", always valid
}
```

An interval's text and JSON keep the time zone, as a date's do (`2024-05-13T00:00:00+02:00[Europe/Paris]/2024-05-20T00:00:00+02:00[Europe/Paris]`), and `yuga.with(interval).interval(text)` reads them back. `toISOString()` writes both ends in UTC.

Type your own functions with `yuga.Yuga.Unchecked` (a date that may be invalid) and `yuga.Readable` (what `yuga()` takes), from `import type { yuga } from "yugajs"`. Durations, intervals and recurrence rules work the same way.

[Try it in your browser](https://yuga.igan.dev/playground/), with every addon loaded.

**Why not just use Temporal?** Temporal has no format tokens, throws on loose strings, and its only start of a unit is `startOfDay()`. yuga adds those, makes calendars and durations easier to work with, and stays Day.js-compatible in its core, so moving from Day.js takes far less work than a rewrite. [More on when each fits](https://yuga.igan.dev/about/why-not-temporal/).

## Dates without a time zone

A birthday or a holiday is a date, not a moment: as a date at midnight it moves to the day before when converted to a zone further west. The `plain` addon has two values without a time zone, which follow `Temporal.PlainDate` and `Temporal.PlainDateTime`:

```ts
import { yuga as base } from "yugajs";
import { bounds } from "yugajs/addons/bounds";
import { diff } from "yugajs/addons/diff";
import { plain } from "yugajs/addons/plain";

const yuga = base.with(plain, bounds, diff);
const birthday = yuga.plainDate("2024-05-10");

if (!birthday.isValid()) throw new Error(birthday.reason); // text may be invalid

birthday.add(1, "month").toString(); // "2024-06-10"
birthday.diff("2024-05-01"); // 9, in days
birthday.isBefore("2025-01-01"); // true
JSON.stringify(birthday); // "\"2024-05-10\""

const alarm = birthday.toPlainDateTime({ hour: 7 });

alarm.toString(); // "2024-05-10T07:00:00"
alarm.in("Asia/Jerusalem").toString(); // "2024-05-10T07:00:00+03:00[Asia/Jerusalem]"
```

Text with an offset or a zone is read as the clock it shows, text with a `Z` is a moment and no plain value. Comparing a plain value with a date of `yuga()` is a type error: `yuga.plainDate(date)` takes its date in its own zone. `<` and `>` compare to the microsecond (from about 1690 to 2250, further out close clocks are equal), for exact nanoseconds use `isBefore` and `isAfter` (`bounds` addon); ordinary dates compare whole milliseconds. `set` comes with `setters`, `until` and `since` with `duration`, and other calendars with `chronology`.

`format` (with its `localized-format` and `advanced-format` tokens), `toLocaleString`, and `from` and `to` of `relative-time` print them in every locale, as they print a date of the same clock. A token a value has no answer for is written as it is, so the mistake shows: the offset, zone and timestamp, and the time of a `plainDate`. A `plainDate`'s `LLL` and `LLLL` are its date. `format()` without a template is `toString`'s text without the fraction of a second, in the ISO calendar. Its relative time counts in days and longer: "today", "tomorrow", "in 3 days", by the installed thresholds of a day and longer. A locale's own `relativeTime` strings, and an explicit `numeric`, are used instead of those words. `in(zone)` takes the `disambiguation` addon's option.

```ts
const printed = base.with(plain, localizedFormat, relativeTime);
const day = printed.plainDate("2024-05-05");

if (!day.isValid()) throw new Error(day.reason);

day.format("LLLL"); // "Sunday, May 5, 2024"
day.format("D MMMM HH:mm"); // "5 May HH:mm"
day.toLocaleString("de", { dateStyle: "long" }); // "5. Mai 2024"
day.from("2024-05-04"); // "tomorrow"
```

With `interval` too, a range of days or of date and times is an interval. It excludes its end, as every interval does, and `{ start, last }` makes one from its last day. `format` and `formatRange` name the first and the last day in it:

```ts
const ranged = base.with(plain, interval);
const holiday = ranged.interval({ start: ranged.plainDate("2024-05-01"), last: "2024-05-05" });
const stay = ranged.plainDate.interval("2024-05-01", "2024-05-05");

if (!holiday.isValid() || !stay.isValid()) throw new Error("not a range");

holiday.count("day"); // 5
holiday.toString(); // "2024-05-01/2024-05-06"
stay.count("day"); // 4
stay.formatRange(); // "May 1 – 4, 2024"
stay.in("Asia/Tokyo").toString(); // an ordinary interval, from midnight to midnight
```

A recurrence rule's `exclude` takes a date without a time, which skips that whole day, a date with a time, which removes the occurrence at that moment, and with `interval` an interval, which skips every occurrence that starts in it. `until` as a date without a time includes its day:

```ts
const office = base.with(plain, interval, recurrence);

office.recurrence(
  {
    frequency: "daily",
    until: "2027-05-31",
    exclude: ["2027-05-13", office.interval("2027-05-01", "2027-05-06")],
  },
  "2027-04-28 10:00"
);
```

`toString()` writes each skipped occurrence as an `EXDATE`, which is all iCalendar has. A rule with more than 1,000,000 of them is written as `"Invalid Recurrence"`.

`yuga.plainDate.interval(…)` and `yuga.plainDateTime.interval(…)` read all they are given as plain, their own `toString` too. Mixing a plain value and a date of `yuga()`, a date and a date and time, or counting a date interval in hours is a type error. A recurrence rule without a time zone has `intervals()` of them, `merge` and `xor` take lists of them. With `business-days` a plain value has `businessAdd` and the rest (holidays may be plain dates), and with `chronology` it has `chronology("hebrew")` and other calendars.

The other methods of a date work on plain values too, each with its addon and in any order: `startOf` and `endOf` (`bounds`; the last day of a date, the last nanosecond of a date and time), `dayOfYear`, `isLeapYear`, the week numbers of `weeks`, `preciseDiff`, `locale("fr")` (`locales`), `isBetween`, `yuga.min`, `yuga.max` and `yuga.median` of one kind (`min-max`), `toObject` and `toArray` (no time for a date), `round`, `floor` and `ceil` on a date and time, `calendar()` (`calendar`; no time for a date), and `isToday`, `isTomorrow`, `isYesterday`, `fromNow` and `toNow`. The last five, and `calendar()` without a reference, compare with today in the system's time zone. `yuga.preciseDiff(a, b)` takes plain values, and with `custom-parse-format` they are read with a format: `yuga.plainDate("15/03/2024", "DD/MM/YYYY")`. With `chronology`, parts may name the month by `monthCode`.

## Your own addons

An addon is one object: its `id`, the addons it `requires`, its `install`, and a part in `when` for each other addon it does more with. A part runs once for a factory that has both, in whatever order they are given.

```ts
import { defineAddon, type yuga as Types, yuga as base } from "yugajs";
import { diff } from "yugajs/addons/diff";
import { interval } from "yugajs/addons/interval";

// A `toString` that is the ISO string.
const isoToString = defineAddon<undefined, "isoToString" | "diff">({
  id: "isoToString",
  requires: [diff],
  install({ Class, yuga }) {
    const previous = yuga.$.previous("toString");

    Class.prototype.toString = function (this: Types.Yuga): string {
      return this.isValid() ? this.toISOString() : previous.f!.call(this);
    };
  },
  when: {
    interval({ yuga }) {
      // `yuga.interval` is here, with its types.
    },
  },
});

const yuga = base.with(isoToString, interval);
```

To type the members an addon adds, and to make its `id` known to the `when` of other addons, declare an entry of `yuga.AddonKinds` (see the comment of `defineAddon`).

## Times that happen twice, or not at all

Clocks that spring forward skip a time, clocks that fall back repeat one. Reading takes `Temporal`'s `"compatible"` choice: a skipped time moves forward, a repeated one is the earlier. `yugajs/addons/disambiguation` adds the choice to the options: `"compatible"`, `"earlier"`, `"later"` or `"reject"`, which gives an invalid date whose `reason` is `"skipped-time"` or `"repeated-time"`.

```ts
import { yuga as base } from "yugajs";
import { disambiguation } from "yugajs/addons/disambiguation";

const yuga = base.with(disambiguation);
const zone = "America/New_York";

// The times a booking form can offer for a typed one: one, two, or none.
const timesOf = (typed: string) => {
  const date = yuga(typed, { zone, disambiguation: "reject" });

  if (date.isValid()) return [date];
  if (date.reason !== "repeated-time") return []; // "skipped-time", or unreadable text

  return (["earlier", "later"] as const)
    .map((choice) => yuga(typed, { zone, disambiguation: choice }))
    .filter((found) => found.isValid());
};

timesOf("2026-11-01 01:30").map((date) => date.toISOString(true)); // ["2026-11-01T01:30:00.000-04:00", "2026-11-01T01:30:00.000-05:00"]
timesOf("2026-03-08 02:30"); // []
```

## Calendar files from Outlook

Outlook and Exchange name time zones as Windows does (`TZID=Pacific Standard Time`), which `Temporal` doesn't know: such a rule is invalid, its `reason` `"unknown-zone"`. The names are a pack of their own, from CLDR, only apps that import it pay for it (about 1.5 kB of brotli):

```ts
import { yuga as base } from "yugajs";
import { recurrence } from "yugajs/addons/recurrence";
import windows from "yugajs/zones/windows";

const yuga = base.with(recurrence);
yuga.define({ zones: windows }); // after `with(recurrence)`, then for every factory that has it

yuga.recurrence("DTSTART;TZID=Pacific Standard Time:20240515T100000\nRRULE:FREQ=DAILY").or(null)
  ?.timeZoneId; // "America/Los_Angeles"
```

`zones` also takes names of your own (`{ "Head Office": "Europe/Paris" }`). The old display names (`"(UTC-08:00) Pacific Time (US & Canada)"`) aren't in CLDR's data, define the ones your files have.

## Where Day.js gets it wrong

Day.js's `timezone` plugin carries one offset on the instance, so arithmetic that crosses a DST change lands on the wrong instant or on a time that doesn't exist. yuga reads the zone's real offset at every step. Each result below was run with Day.js 1.11.23 and yuga, in `TZ=UTC` and `TZ=Asia/Tokyo` (same output in both):

```ts
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc.js";
import timezone from "dayjs/plugin/timezone.js";
import { yuga as base } from "yugajs";
import { bounds, format } from "yugajs/addons";

dayjs.extend(utc);
dayjs.extend(timezone); // yuga has time zones in core
const yuga = base.with(bounds, format);

const f = "YYYY-MM-DD HH:mm Z";

// Add a day across the New York spring-forward (2024-03-10)
dayjs.tz("2024-03-09 12:00", "America/New_York").add(1, "day").format(f); // "2024-03-10 12:00 -05:00" (that's 13:00 EDT)
yuga.tz("2024-03-09 12:00", "America/New_York").or(null)?.add(1, "day").format(f); // "2024-03-10 12:00 -04:00"

// Add an hour across it
dayjs.tz("2024-03-10 01:30", "America/New_York").add(1, "hour").format(f); // "2024-03-10 02:30 -05:00" (a time that doesn't exist)
yuga.tz("2024-03-10 01:30", "America/New_York").or(null)?.add(1, "hour").format(f); // "2024-03-10 03:30 -04:00"

// Convert a moment to a zone, then add a day
dayjs("2024-03-10T06:30:00Z").tz("America/New_York").add(1, "day").format(f); // "2024-03-11 01:30 -05:00"
yuga("2024-03-10T06:30:00Z").or(null)?.tz("America/New_York").add(1, "day").format(f); // "2024-03-11 01:30 -04:00"

// Start of a day whose midnight doesn't exist (Sao Paulo, 2018-11-04)
dayjs.tz("2018-11-04 12:00", "America/Sao_Paulo").startOf("day").format(f); // "2018-11-04 00:00 -03:00" (skipped by the clocks)
yuga.tz("2018-11-04 12:00", "America/Sao_Paulo").or(null)?.startOf("day").format(f); // "2018-11-04 01:00 -02:00"
```

The rest of the differences, each on purpose, are on the [Day.js parity](https://yuga.igan.dev/about/dayjs-parity/) page.

## Tests, speed and size

<a href="https://vitest.igan.dev/yuga/"><img src="https://vitest.igan.dev/yuga/banner.svg" alt="yuga's latest report: the benchmarks it is first in, and its size in brotli" width="100%"></a>

The picture is `main`'s latest [report](https://vitest.igan.dev/yuga/), with every test, each benchmark against the best other library, and what is in the bundle. The size on it is core's. Each addon you install adds its own.

## Requirements

yuga needs the native `Temporal` API: Node.js 26+, Chrome 144, Firefox 139 or Safari 27.3 (the first versions that ship it). It doesn't bundle a polyfill. Elsewhere, load [`temporal-polyfill`](https://www.npmjs.com/package/temporal-polyfill) once, before anything imports yugajs. With it, Node.js 20 is the oldest that works (Node.js 18 lacks methods yuga uses):

```ts
import "temporal-polyfill/global"; // defines globalThis.Temporal only when it's missing
// Other calendars than ISO and Gregorian (`chronology("hebrew")`) need "temporal-polyfill/full/global".
import { yuga } from "yugajs";
```

For TypeScript 6 or later, the types use the global `Temporal` and reference TypeScript's `esnext.temporal` lib for it, so don't import `temporal-polyfill/types/global` as well (duplicate identifiers). TypeScript 5.x has no such lib: set `skipLibCheck` and import `temporal-polyfill/types/global`. With `skipLibCheck` but without that import there is no error, but the Temporal types, and what includes them, such as the dates `yuga()` and `diff` accept, silently become `any`.

Locales built from a language tag also read `Intl.Locale#getWeekInfo`, which is older than `Temporal` everywhere except Firefox, where it needs 153 (Node.js 24, Chrome 130, Safari 17); Node.js 20 and 22 have the older `weekInfo`, which yuga reads too. `temporal-polyfill` is needed in every browser before Temporal and in Node.js below 26, and is safe to always load. `@formatjs/intl-locale` is only for week info (Firefox 139 to 152, and browsers older than Temporal that lack it, language-tag locales): without it their weeks start on Monday with a Saturday and Sunday weekend, and the `Intl.DurationFormat` polyfill is optional (older browsers get `format()` output from the duration-format addon). CI tests the latest Chromium, Firefox and WebKit through Playwright. See [Install](https://yuga.igan.dev/start/install/#requirements) for its polyfill.

[Start here](https://yuga.igan.dev/start/install/), or [move from Day.js](https://yuga.igan.dev/migrate/from-dayjs/). Every push's tests, benchmarks and bundle size are on [vitest.igan.dev/yuga](https://vitest.igan.dev/yuga/). To help, see [CONTRIBUTING.md](CONTRIBUTING.md). If yuga saved you from a DST bug, a ⭐ helps others find it.

<br>

<a href="https://igan.dev"><img src="https://raw.githubusercontent.com/igan-project/atmospherics/main/brand/logo/igan-banner.svg" alt="igan" height="40"></a>

yuga is an [igan](https://igan.dev) library, MIT licensed.
