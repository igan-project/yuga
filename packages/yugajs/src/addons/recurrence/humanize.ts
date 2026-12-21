import { type yuga as yugaType } from "yugajs";
import { en, locales } from "../locales/registry.js";
import { templateFor } from "../../helpers/localized-format.js";
import { unitWords } from "../../helpers/relative-words.js";
import { type Calendar } from "./calendar.js";

const words: yugaType.RecurrenceWords = {
  every: "every",
  weekday: "weekday",
  on: "on",
  in: "in",
  onThe: "on the",
  dayOfMonth: "day of the month",
  dayOfYear: "day of the year",
  inWeek: "in week",
  at: "at",
  atMinute: "at minute",
  atSecond: "at second",
  until: "until",
  for: "for",
  time: "time",
  times: "times",
  instance: "instance",
  weekStartsOn: "week starts on",
  with: "with",
  additionalDate: "additional date",
  additionalDates: "additional dates",
  excluding: "excluding",
  date: "date",
  dates: "dates",
  and: "and",
  last: "last",
  toLast: "to last",
  startingFrom: "starting from %s",
  skipBackward: "or the previous valid date if it doesn't exist",
  skipForward: "or the next valid date if it doesn't exist",
};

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

/**
 * The rule in words (`"every 2 weeks on Monday and Wednesday at 9:30 AM EST for 10 times"`), the
 * same parts as rrule-temporal's `toText`: names, ordinals, units and times come from the rule's
 * locale, the connecting words from its `recurrence` (English's for the ones it lacks).
 */
export const humanize = (
  rule: yugaType.RecurrenceRule,
  options: yugaType.RecurrenceHumanizeOptions | undefined,
  cal?: Calendar
): string => {
  const { frequency, interval, count, until, byMonth, byWeekNumber, byYearDay, byMonthDay, byDay } =
    rule;
  const { byHour, byMinute, bySecond, byPosition, weekStart, dates, except, start, allDay } = rule;
  const locale = <yugaType.Locale<"recurrence">>(locales[start.$l] ?? en);
  // NOTE: Each word the locale has as a string falls back to English's on its own, so do the names
  // and the `every` it leaves empty or short.
  const w = <yugaType.RecurrenceWords>{ ...words };

  for (const [name, value] of Object.entries(locale.recurrence ?? {})) {
    if (typeof value === "string" || (name === "every" && typeof value === "function")) {
      (<typeof w & Record<string, unknown>>w)[name] = value;
    }
  }

  const join = (list: readonly string[]) =>
    list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")} ${w.and} ${list.at(-1)}`;
  const ordinalOf = (n: number) => String(locale.ordinal(n)).replace(/^\[|]$/g, "");
  const ordinal = (n: number) =>
    n < 0 ? (n === -1 ? w.last : `${ordinalOf(-n)} ${w.toLast}`) : ordinalOf(n);
  // NOTE: The positions from the start of the period first, then the ones from its end (the options
  // are sorted the other way, `-1` first).
  const signed = (list: readonly number[]) =>
    [...list.filter((n) => n > 0), ...list.filter((n) => n < 0)].map(ordinal);
  // NOTE: WebKit's Arabic long date has a comma after the month, Chromium and Firefox don't. The
  // rule's text has the others' (`format` keeps `Intl`'s own).
  const dateTemplate = templateFor(locale, "LL");
  const dateFormat = /^ar\b/i.test(locale.name)
    ? dateTemplate.replace(/MMMM،\s/, "MMMM ")
    : dateTemplate;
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
    const text = unitWords(key + key, n, true, locale.name, true, "always");
    const phrase = /undefined/.test(text) ? `${n} week${n === 1 ? "" : "s"}` : text;

    return n === 1 ? phrase.replace(/\s*\p{Nd}+\s*/u, " ").trim() : phrase;
  };
  const weekdays = byDay ?? (frequency === "weekly" ? [weekdayNames[start.d]!] : undefined);
  const set = new Set(
    (weekdays ?? []).map((day) => weekdayNames.indexOf(typeof day === "object" ? day.weekday : day))
  );
  const work = set.size === 5 && [1, 2, 3, 4, 5].every((day) => set.has(day));
  const all = set.size === 7;
  const every = w.every;
  const out: string[] = [
    (typeof every === "function" ? every(interval, unit ?? frequency[0]!) : every) ||
      <string>words.every,
  ];
  const nameOf = (day: yugaType.RecurrenceNormalDay) => {
    const n = typeof day === "object" ? day.nth : 0;
    const at = weekdayNames.indexOf(typeof day === "object" ? day.weekday : day);
    const name = locale.weekdays[at] || en.weekdays[at]!;

    return n ? `${ordinal(n)} ${name}` : name;
  };
  const hourly = frequency === "hourly" || frequency === "minutely" || frequency === "secondly";
  const key = unit ?? frequency[0]!;

  if (frequency === "weekly" && interval === 1 && work) out.push(w.weekday);
  else if (frequency === "weekly" && interval === 1 && all) out.push(unitOf("d", 1));
  else out.push(...(interval === 1 ? [unitOf(key, 1)] : [unitOf(key, interval)]));

  if (weekdays && ((frequency === "weekly" && !work && !all) || frequency !== "weekly")) {
    out.push(w.on, join(weekdays.map(nameOf)));
  }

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
              (<yugaType.YugaClass>start.constructor).create(
                found.first * 864e5 + 432e5,
                "UTC",
                locale.name,
                cal.id
              )
            )).format("MMMM");
          }
        }
      }

      return num + "L".repeat(+leap);
    }

    return locale.months[num - 1] || en.months[num - 1]!;
  };

  if (byMonth) out.push(w.in, join(byMonth.map(monthName)));
  if (byMonthDay) out.push(w.onThe, join(signed(byMonthDay)), w.dayOfMonth);
  if (byYearDay) out.push(w.onThe, join(signed(byYearDay)), w.dayOfYear);
  if (byWeekNumber) out.push(w.inWeek, join(byWeekNumber.map(String)));
  if (rule.skip !== "omit" && (frequency === "yearly" || frequency === "monthly")) {
    out.push(rule.skip === "backward" ? w.skipBackward : w.skipForward);
  }

  const timed =
    !allDay && (byHour || (!hourly && (byMinute || bySecond || start.h || start.m || start.s)));
  const hours = byHour ?? (timed ? [start.h] : undefined);
  const minutes = hours ? (byMinute ?? [start.m]) : byMinute;
  const seconds = hours ? (bySecond ?? [start.s]) : bySecond;

  if (hours) {
    const times: string[] = [];

    for (const h of hours) {
      for (const m of minutes!) {
        for (const s of seconds!) if (times.length < maxTimes) times.push(clock(h, m, s));
      }
    }

    out.push(w.at, join(times));
    // NOTE: A floating rule (no time zone) has none to show.
    if (options?.zone !== false && start.$z)
      out.push((<yugaType.Yuga<"zoneNames">>start).offsetName());
  } else if (minutes) out.push(w.atMinute, join(minutes.map(String)));
  else if (seconds) out.push(w.atSecond, join(seconds.map(String)));

  if (options?.start) out.push(w.startingFrom.replace("%s", date(start)));
  if (until) out.push(w.until, date(until));
  else if (count) out.push(w.for, String(count), count === 1 ? w.time : w.times);
  if (byPosition) out.push(w.onThe, join(signed(byPosition)), w.instance);
  if (weekStart !== "monday") out.push(w.weekStartsOn, nameOf(weekStart));
  if (dates.length) {
    out.push(
      w.with,
      String(dates.length),
      dates.length === 1 ? w.additionalDate : w.additionalDates
    );
  }
  if (except.length) {
    out.push(w.excluding, String(except.length), except.length === 1 ? w.date : w.dates);
  }

  return out.join(" ");
};
