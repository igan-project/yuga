import { fieldsOf } from "../../internal.js";
import { type yuga as yugaType } from "yugajs";
import { intlName, intlTag } from "../locales/intl-name.js";
import { en } from "../locales/registry.js";
import { templateFor } from "../../shared/localized-format.js";
import { unitWords } from "../../shared/relative-words.js";
import { type Calendar } from "./calendar.js";

const words: yugaType.RecurrenceWords = {
  every: "every {unit}",
  weekday: "every weekday",
  on: "on {days}",
  in: "in {months}",
  monthDay: "on the {days} day of the month",
  yearDay: "on the {days} day of the year",
  weekNumber: "in week {weeks}",
  position: "on the {positions} instance",
  skipBackward: "or the previous valid date if it doesn't exist",
  skipForward: "or the next valid date if it doesn't exist",
  at: "at {times}",
  atMinute: "at minute {minutes}",
  atSecond: "at second {seconds}",
  from: "starting from {date}",
  until: "until {date}",
  count: { one: "for {n} time", other: "for {n} times" },
  nth: "the {ordinal} {day}",
  last: "last",
  toLast: "{ordinal} to last",
  weekStart: "week starts on {day}",
  extraDates: { one: "with {n} additional date", other: "with {n} additional dates" },
  excludeDates: { one: "excluding {n} date", other: "excluding {n} dates" },
  movedDates: { one: "with {n} moved date", other: "with {n} moved dates" },
  and: "and",
};
// NOTE: What a locale has no pack for: only what `Intl` gives (names, unit nouns, lists, dates, times
// and numbers) and no word, the parts in the order of `parts` joined by a middle dot. A weekly rule
// of every weekday names them one by one, a position from the end is a negative number.
const intlWords: yugaType.RecurrenceWords = {
  every: "{unit}",
  weekday: "",
  on: "{days}",
  in: "{months}",
  monthDay: "{days}",
  yearDay: "{days}",
  weekNumber: "{weeks}",
  position: "{positions}",
  skipBackward: "",
  skipForward: "",
  at: "{times}",
  atMinute: "{minutes}",
  atSecond: "{seconds}",
  from: "≥ {date}",
  until: "≤ {date}",
  count: "{n}×",
  nth: "{ordinal} {day}",
  last: "-1",
  toLast: "-{n}",
  weekStart: "[{day}]",
  extraDates: "+{n}",
  excludeDates: "-{n}",
  movedDates: "↔{n}",
  and: "",
  ordinal: "{n}",
};
const order =
  "{every} {on} {in} {monthDay} {yearDay} {weekNumber} {skip} {at} {from} {until} {count} {position} {weekStart} {extra} {exclude} {moved}";

const units = <const>{ yearly: "y", monthly: "M", weekly: "w", daily: "d", hourly: "h" };
/**
 * The weekdays in the order of `day()`, 0 is Sunday.
 */
export const weekdayNames = <const>[
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];
// NOTE: The times of a rule with long lists of hours, minutes and seconds are cut here, rather than
// writing millions of them.
const maxTimes = 100;

type Pattern = yugaType.RecurrencePattern;

/**
 * Chooses the phrase of a table by the first key it has (a table of the result is chosen from
 * again), `other` last.
 */
const pick = (pattern: Pattern | undefined, ...keys: string[]): string => {
  let found = pattern;

  while (typeof found === "object") {
    const table: Record<string, Pattern | undefined> = found;

    found = table[keys.find((key) => table[key] !== undefined) ?? "other"];
  }

  return found ?? "";
};
const fill = (text: string, values: Record<string, string | number | undefined>) =>
  text.replace(/\{(\w+)}/g, (_, name: string) => String(values[name] ?? ""));

/**
 * The rule in words (`"every 2 weeks on Monday and Wednesday at 9:30 AM EST for 10 times"`), the
 * same parts as rrule-temporal's `toText`: names, units and times come from the rule's locale, the
 * phrases that connect them from its `recurrence` (English's for the ones it lacks): whole phrases
 * with placeholders, in the order of its `order`.
 */
export const humanize = (
  rule: yugaType.RecurrenceRule,
  options: yugaType.RecurrenceHumanizeOptions | undefined,
  cal?: Calendar,
  // NOTE: The occurrences at another time, none of them in `dates` or `exclude`.
  moved = 0,
  // NOTE: More dates are excluded than were counted.
  more = false
): string => {
  const { frequency, interval, count, until, byMonth, byWeekNumber, byYearDay, byMonthDay, byDay } =
    rule;
  const { byHour, byMinute, bySecond, byPosition, weekStart, dates, exclude, start, allDay } = rule;
  // NOTE: The locale in the factory of the rule (its packs), `en` for a name nothing registered.
  const locale = <yugaType.Locale<"recurrence">>(
    ((<yugaType.YugaClass<"locales">>start.constructor).f.locales[start.$l] ?? en)
  );
  // NOTE: Each phrase the locale has falls back to English's on its own.
  // NOTE: A locale that isn't English and has no `every` has no phrases: the ones of `Intl` only.
  const terse = !/^en\b/i.test(locale.name) && !locale.recurrence?.every;
  const w = <
    yugaType.RecurrenceWords &
      Record<string, yugaType.RecurrenceWords[keyof yugaType.RecurrenceWords]>
  >{
    ...(terse ? intlWords : words),
  };

  for (const [name, value] of Object.entries(locale.recurrence ?? {}))
    if (value != null) w[name] = value;

  // NOTE: A locale of another language with no phrase for the moved ones takes the one of `Intl`,
  // not an English one among its own.
  if (!/^en\b/i.test(locale.name) && !locale.recurrence?.movedDates)
    w.movedDates = intlWords.movedDates;

  // NOTE: A locale's name is any text it was registered with, English's rules for one `Intl` rejects.
  const intl = <T>(make: (tag: string) => T): T => {
    try {
      return make(intlTag(locale));
    } catch {
      return make("en");
    }
  };
  // NOTE: Numbers are written in the locale's digits when it has no phrases. The digits of plain "ar"
  // are Latin in CLDR 42+ (Node.js, Chromium, Firefox, macOS WebKit) and Arabic-Indic in older data
  // (Linux WebKit's): the newer are written, the same as the date text (`format` always writes
  // Latin digits). The regions' (`ar-SA`) are Arabic-Indic in both.
  const digits = (n: number) =>
    terse
      ? intl(
          (tag) =>
            new Intl.NumberFormat(
              intlName(tag),
              /^ar$/i.test(tag) ? { numberingSystem: "latn" } : {}
            )
        ).format(n)
      : n;
  const plural = intl((tag) => new Intl.PluralRules(tag));
  const ordinals = intl((tag) => new Intl.PluralRules(tag, { type: "ordinal" }));
  // cspell:disable
  // NOTE: CLDR's pairs of Tibetan and Kinyarwanda are "x and y" (English's), of Thai "xและy": Apple's
  // lists have a comma and spaces. Older data (Safari on Linux) has other words for Malayalam, Tajik
  // and Yoruba.
  const glue = <Record<string, string>>{
    bo: " and ",
    ml: ", ",
    rw: " and ",
    tg: " ва ",
    th: "และ",
    yo: " àti",
  };
  // cspell:enable
  const tongue = locale.name.split("-")[0]!.toLowerCase();
  const pair = Object.hasOwn(glue, tongue) ? glue[tongue] : undefined;
  const join = (list: readonly string[]) =>
    pair && list.length === 2 && !w.and
      ? list.join(pair)
      : w.and
        ? list.length < 2
          ? list.join("")
          : `${list.slice(0, -1).join(", ")} ${w.and} ${list.at(-1)}`
        : // NOTE: WebKit's lists isolate each element (U+2068, U+2069), the others' don't, the text is
          // the same without them. A conjunction that ends with a hyphen (Hebrew's "ו-") is spaced
          // from a negative number after it, "ו--3" would read as one long dash.
          // NOTE: Node.js has no lists for Tibetan and Rwandan (English's), Firefox's own differ.
          intl((tag) =>
            new Intl.ListFormat(/^(bo|rw)\b/i.test(tag) ? "en" : tag).formatToParts(list)
          )
            .map(({ value }) => value.replace(/[\u2068\u2069]/g, ""))
            .map((value, at, all) =>
              value.endsWith("-") && /^[\u200e\u200f]?[-\u2212]/.test(String(all[at + 1]))
                ? `${value} `
                : value
            )
            .join("");
  // NOTE: `key` is a weekday's number, or `D` for the days of a month or year and positions.
  const ordinalOf = (n: number, key: string) =>
    w.ordinal
      ? fill(pick(w.ordinal, key, `#${n}`, ordinals.select(n)), { n: digits(n) })
      : String(locale.ordinal(n)).replace(/^\[|]$/g, "");
  // NOTE: Without phrases a position from the end is the negative number `Intl` writes (right to
  // left it has the mark that keeps its sign in front, a bare hyphen would show behind the digits).
  const ordinal = (n: number, key: string) =>
    n < 0 && terse
      ? String(digits(n))
      : n < 0
        ? fill(
            n === -1
              ? pick(w.last, key)
              : pick(w.toLast, String(-n), key, plural.select(-n), ordinals.select(-n)),
            { ordinal: ordinalOf(-n, key), n: digits(-n) }
          )
        : ordinalOf(n, key);
  // NOTE: The positions from the start of the period first, then the ones from its end (the options
  // are sorted the other way, `-1` first).
  const signed = (list: readonly number[]) =>
    join([...list.filter((n) => n > 0), ...list.filter((n) => n < 0)].map((n) => ordinal(n, "D")));
  const dateFormat = templateFor(locale, "LL");
  const date = (value: yugaType.Yuga) =>
    (<yugaType.Yuga<"format" | "locales">>value).format(dateFormat);
  const clock = (h: number, m: number, s: number) =>
    (<yugaType.YugaClass<"format" | "locales">>start.constructor)
      .create(Date.UTC(2e3, 0, 1, h, m, s), "UTC", locale.name, "iso8601")
      .format(templateFor(locale, s ? "LTS" : "LT"));
  const unit = units[<keyof typeof units>frequency];
  const unitOf = (key: string, n: number) => {
    // NOTE: The words of a count (`"2 weeks"`) without it for 1 (`"week"`), the unit alone. Day.js's
    // strings (and English's) have no weeks, English's are used for them.
    const text = unitWords(key + key, n, true, locale, true, "always");
    const phrase = /undefined/.test(text) ? `${n} week${n === 1 ? "" : "s"}` : text;

    return n === 1 ? phrase.replace(/\s*\p{Nd}+\s*/u, " ").trim() : phrase;
  };
  const weekdays =
    byDay ?? (frequency === "weekly" ? [weekdayNames[fieldsOf(start)[7]!]!] : undefined);
  const set = new Set(
    (weekdays ?? []).map((day) => weekdayNames.indexOf(typeof day === "object" ? day.weekday : day))
  );
  const work = !terse && set.size === 5 && [1, 2, 3, 4, 5].every((day) => set.has(day));
  const all = !terse && set.size === 7;
  const nameOf = (day: yugaType.RecurrenceNormalDay) => {
    const n = typeof day === "object" ? day.nth : 0;
    const at = weekdayNames.indexOf(typeof day === "object" ? day.weekday : day);
    const name = w.onDays?.[at] || locale.weekdays[at] || en.weekdays[at]!;

    return n ? fill(w.nth, { ordinal: ordinal(n, String(at)), day: name }) : name;
  };
  const hourly = frequency === "hourly" || frequency === "minutely" || frequency === "secondly";
  const key = unit ?? frequency[0]!;
  // NOTE: A weekly rule of every weekday, or of every day, is "every weekday" and "every day".
  const every =
    frequency === "weekly" && interval === 1 && work
      ? w.weekday
      : fill(
          pick(
            w.every,
            ...(frequency === "weekly" && interval === 1 && all ? ["d"] : [key]),
            String(interval),
            plural.select(interval)
          ),
          {
            n: digits(interval),
            unit: unitOf(frequency === "weekly" && interval === 1 && all ? "d" : key, interval),
          }
        );
  const parts: Record<string, string> = { every };

  if (weekdays && ((frequency === "weekly" && !work && !all) || frequency !== "weekly"))
    parts["on"] = fill(w.on, { days: join(weekdays.map(nameOf)) });

  // NOTE: A month of another calendar is named by the chronology, in the locale, from the first day
  // of a year of the calendar that has it (a leap month needs a leap year), the way `format("MMMM")`
  // writes it. The month's number (`5L`) is left when no year in reach has it.
  const monthName = (month: yugaType.RecurrenceMonth | 13 | yugaType.RecurrenceLeapMonth) => {
    const leap = typeof month === "object";
    const num = leap ? month.month : month;

    if (cal && !cal.gregorian) {
      const around = cal.of(Math.floor(start.$e / 864e5))[0];

      for (let gap = 0; gap < 200; gap++) {
        for (const year of [around + gap, around - gap]) {
          const found = cal.year(year)?.months.find((own) => own.num === num && own.leap === leap);

          if (found) {
            return (<yugaType.Yuga<"format" | "locales">>(
              start.constructor.create(found.first * 864e5 + 432e5, "UTC", locale.name, cal.id)
            )).format("MMMM");
          }
        }
      }

      return num + "L".repeat(+leap);
    }

    return w.inMonths?.[num - 1] || locale.months[num - 1] || en.months[num - 1]!;
  };

  if (byMonth) parts["in"] = fill(w.in, { months: join(byMonth.map(monthName)) });
  if (byMonthDay) parts["monthDay"] = fill(w.monthDay, { days: signed(byMonthDay) });
  if (byYearDay) parts["yearDay"] = fill(w.yearDay, { days: signed(byYearDay) });
  if (byWeekNumber)
    parts["weekNumber"] = fill(w.weekNumber, { weeks: join(byWeekNumber.map(String)) });
  if (rule.skip !== "omit" && (frequency === "yearly" || frequency === "monthly")) {
    parts["skip"] = rule.skip === "backward" ? w.skipBackward : w.skipForward;
  }

  const timed =
    !allDay &&
    (byHour || (!hourly && (byMinute || bySecond || start.hour || start.minute || start.second)));
  const hours = byHour ?? (timed ? [start.hour] : undefined);
  const minutes = hours ? (byMinute ?? [start.minute]) : byMinute;
  const seconds = hours ? (bySecond ?? [start.second]) : bySecond;

  if (hours) {
    const times: string[] = [];

    for (const h of hours) {
      for (const m of minutes!) {
        for (const s of seconds!) if (times.length < maxTimes) times.push(clock(h, m, s));
      }
    }

    // NOTE: A floating rule (no time zone) has no name to show.
    const zone =
      options?.zone !== false && start.$z ? (<yugaType.Yuga<"zoneNames">>start).offsetName() : "";

    // NOTE: A phrase can depend on the first hour as it is written ("a la 1:00", "a las 2:00").
    parts["at"] = fill(pick(w.at, String(Number(/\d+/.exec(times[0]!)?.[0]))), {
      times: `${join(times)} ${zone}`.trim(),
    });
  } else if (minutes) parts["at"] = fill(w.atMinute, { minutes: join(minutes.map(String)) });
  else if (seconds) parts["at"] = fill(w.atSecond, { seconds: join(seconds.map(String)) });

  if (options?.start) parts["from"] = fill(w.from, { date: date(start) });
  if (until) parts["until"] = fill(w.until, { date: date(until) });
  else if (count) parts["count"] = fill(pick(w.count, plural.select(count)), { n: digits(count) });
  if (byPosition) parts["position"] = fill(w.position, { positions: signed(byPosition) });
  if (weekStart !== "monday") parts["weekStart"] = fill(w.weekStart, { day: nameOf(weekStart) });
  if (dates.length)
    parts["extra"] = fill(pick(w.extraDates, plural.select(dates.length)), {
      n: digits(dates.length),
    });
  if (exclude.length)
    parts["exclude"] = fill(pick(w.excludeDates, plural.select(exclude.length)), {
      n: digits(exclude.length) + (more ? "+" : ""),
    });

  if (moved) parts["moved"] = fill(pick(w.movedDates, plural.select(moved)), { n: digits(moved) });

  if (terse) return Object.values(parts).filter(Boolean).join(" · ");

  // NOTE: A locale's own `order` may have no `{moved}`, it then comes last.
  const template = w.order ?? order;

  return fill(template.includes("{moved}") ? template : `${template} {moved}`, parts)
    .replace(/ {2,}/g, " ")
    .replace(/^ | $/g, "");
};
