---
"yugajs": minor
---

**Breaking:** invalid values have a type of their own, so TypeScript makes you check a value that was read before you use it. What runs gives the same results.

```ts
// Before
yuga(input).add(1, "day");

// After: `yuga(input)` is a `Yuga | Yuga.Invalid`
yuga(input).or(null)?.add(1, "day");

const date = yuga(input);
if (date.isValid()) date.add(1, "day");
else date.reason; // why
```

What may be invalid:

- Text, numbers, `Date`s, `null`, objects and arrays read by `yuga()`, `utc`, `tz`, `unix` or a format.
- `yuga.duration()` of text, or of an amount typed `number`. Amounts written in the code (`duration({ minutes: 5 })`, `as const`) give a `Duration`.
- `yuga.interval()` and `yuga.recurrence()`, and their methods that can fail (`withStart`, `withEnd`, `rule.with`, `rule.cancel`, `rule.move`, `keepLocalTime` on an interval).
- `periods`, `parseZone`, `min`, `max`, `median` and `preciseDiff` given text.
- A unit, a time zone or an offset from a `string` variable, and `set` with `{ overflow: "reject" }`.

`yuga()`, a valid value and a `Temporal` value in the ISO calendar give valid values.

**Breaking:** a calculation with a number written in the code gives a valid value, with a `number` one that may be invalid: `add`, `subtract`, `set`, `businessAdd`, `businessSubtract`, and `add` and `subtract` of a duration. To walk over days without a check per step, iterate an interval:

```ts
// `monday.add(i, "day")` may be invalid: `i` is a `number`
for (let i = 0; i < 7; i++) monday.add(i, "day").or(null)?.format("ddd");

// Every `day` is valid
for (const day of yuga.interval({ start: monday, duration: { days: 7 } }).iterate(1, "day")) {
  day.format("ddd");
}
```

`interval({ start, duration })` (or `end`) of a valid date and a duration written in the code that isn't negative is a valid interval. A generic wrapper around `round`, `floor` or `ceil` needs a constraint narrower than `number` (`<const N extends 15 | 30>`); one around `utcOffset` takes `(n: number)`, a narrower generic constraint doesn't work.

A handler set with `yuga.$.handlers` may return an invalid date. A method that takes another date takes a valid one, or text as before, never an unchecked value.

New on dates, durations, intervals and rules:

- `isValid()` narrows the type both ways.
- `or(fallback)` gives the value, or the fallback (a valid value or `null`) when it's invalid.
- `reason` says why an invalid value is invalid:
  - date and rule: `"unreadable"`, `"unknown-zone"`, `"unknown-calendar"`, `"out-of-range"`, and of a date with the `disambiguation` addon `"skipped-time"` and `"repeated-time"`
  - duration: `"unreadable"`, `"out-of-range"`
  - interval: those of a date, and `"end-before-start"`

New type names: `yuga.Yuga.Invalid`, `yuga.Yuga.Unchecked` (valid or not), and the same for `Duration`, `Interval` and `Recurrence`; `yuga.Readable` and `yuga.Duration.Readable` (what reading takes); `yuga.Of<typeof factory>` (the types of your factory's values); `yuga.ValueClass` (for an addon with its own kind of value).

`Yuga.Valid`, `Duration.Valid`, `Interval.Valid` and `Recurrence.Valid` are removed: `Yuga`, `Duration`, `Interval` and `Recurrence` are the valid values.

**Breaking:** numbers and texts written in the code that are not allowed are now type errors: the increments of `round`, `floor` and `ceil`, a `utcOffset` of a day or more, and the `year` and `day` starts of `periods`. With a `number` or `string` variable the result may be invalid.
