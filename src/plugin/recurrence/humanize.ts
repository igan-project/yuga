import { Yuga, yuga, type yuga as yugaType } from "yugajs";
import { unitWords } from "yugajs/extension/relative-time";
import { templateFor } from "yugajs/extension/localized-format";

declare module "yugajs" {
  export namespace yuga {
    /**
     * The words `rule.humanize()` joins, each a string (a function for `every`). A locale supplies
     * the ones it translates in its `recurrence`, English's are used for the rest.
     */
    export interface RecurrenceWords {
      /**
       * Before the unit (`"every day"`, `"every 2 weeks"`). A function gets the interval and the
       * unit's letter (`"y"`, `"M"`, `"w"`, `"d"`, `"h"`, `"m"`, `"s"`), for words that agree with
       * the unit.
       */
      every: string | ((interval: number, unit: string) => string);
      /**
       * "every weekday", Monday to Friday.
       */
      weekday: string;
      /**
       * Before weekdays (`"on Monday"`).
       */
      on: string;
      /**
       * Before months (`"in March"`).
       */
      in: string;
      /**
       * Before the days of the month or year (`"on the 1st and last day of the month"`).
       */
      onThe: string;
      dayOfMonth: string;
      dayOfYear: string;
      /**
       * Before the weeks of the year (`"in week 2"`).
       */
      inWeek: string;
      /**
       * Before the times (`"at 9:30 AM"`).
       */
      at: string;
      atMinute: string;
      atSecond: string;
      /**
       * Before the first date, with `start`.
       */
      startingFrom: string;
      until: string;
      /**
       * Before the count (`"for 10 times"`).
       */
      for: string;
      time: string;
      times: string;
      /**
       * After the positions (`"on the 1st instance"`).
       */
      instance: string;
      weekStartsOn: string;
      with: string;
      additionalDate: string;
      additionalDates: string;
      excluding: string;
      date: string;
      dates: string;
      /**
       * Joins the last two items of a list.
       */
      and: string;
      /**
       * The last (`"last Friday"`).
       */
      last: string;
      /**
       * After the ordinal of a position from the end (`"2nd to last Friday"`).
       */
      toLast: string;
    }

    export interface Locale {
      /**
       * The words of `rule.humanize()` the locale translates, English's for the rest.
       *
       * Available with `yugajs/plugin/recurrence`.
       */
      recurrence?: Partial<RecurrenceWords>;
    }

    /**
     * The options of a rule's `humanize`.
     */
    export interface RecurrenceHumanizeOptions {
      /**
       * Add the date of the start (`"starting from January 6, 2025"`), `false` by default.
       */
      start?: boolean;
      /**
       * Add the time zone's abbreviation after the times (`"at 9:30 AM EST"`), `true` by default.
       */
      zone?: boolean;
    }
  }
}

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
};

const units = <const>{ yearly: "y", monthly: "M", weekly: "w", daily: "d", hourly: "h" };
const days = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
// NOTE: The times of a rule with long lists of hours, minutes and seconds are cut here, rather than
// writing millions of them.
const maxTimes = 100;

// NOTE: A locale that throws (a custom `every`, `ordinal` or names) is English for that part.
const named = (name: unknown): string => {
  if (typeof name !== "string" || !name) throw new TypeError("no name");

  return name;
};

const safely = <T>(read: () => T, fallback: () => T): T => {
  try {
    return read();
  } catch {
    return fallback();
  }
};

/**
 * The rule in words (`"every 2 weeks on Monday and Wednesday at 9:30 AM EST for 10 times"`), the
 * same parts as rrule-temporal's `toText`: names, ordinals, units and times come from the rule's
 * locale, the connecting words from its `recurrence` (English's for the ones it lacks).
 */
export const humanize = (
  rule: yugaType.RecurrenceRule,
  options: yugaType.RecurrenceHumanizeOptions | undefined
): string => {
  const { freq, interval, count, until, byMonth, byWeekNo, byYearDay, byMonthDay, byDay } = rule;
  const { byHour, byMinute, bySecond, bySetPos, weekStart, dates, except, start, allDay } = rule;
  const locale = yuga.locales[start.$l] ?? yuga.en;
  // NOTE: Each word the locale has as a string falls back to English's on its own.
  const w = <yugaType.RecurrenceWords>{ ...words };

  // NOTE: A getter or a proxy that throws is English's words, the ones read before it stay.
  safely(
    () => {
      for (const [name, value] of Object.entries(locale.recurrence ?? {})) {
        if (typeof value === "string" || (name === "every" && typeof value === "function")) {
          (<Record<string, unknown>>(<unknown>w))[name] = value;
        }
      }
    },
    () => undefined
  );

  const join = (list: readonly string[]) =>
    list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")} ${w.and} ${list.at(-1)}`;
  const ordinalOf = (n: number) =>
    safely(
      () => String(locale.ordinal(n)).replace(/^\[|]$/g, ""),
      () => String(yuga.en.ordinal(n))
    );
  const ordinal = (n: number) =>
    n < 0 ? (n === -1 ? w.last : `${ordinalOf(-n)} ${w.toLast}`) : ordinalOf(n);
  // NOTE: The positions from the start of the period first, then the ones from its end (the options
  // are sorted the other way, `-1` first).
  const signed = (list: readonly number[]) =>
    [...list.filter((n) => n > 0), ...list.filter((n) => n < 0)].map(ordinal);
  const date = (value: yugaType.Yuga) => value.format(templateFor(locale, "LL"));
  const clock = (h: number, m: number, s: number) =>
    Yuga.create(Date.UTC(2e3, 0, 1, h, m, s), "UTC", locale.name, "iso8601").format(
      templateFor(locale, s ? "LTS" : "LT")
    );
  const unit = units[<keyof typeof units>freq];
  const unitOf = (key: string, n: number) => {
    // NOTE: The words of a count (`"2 weeks"`) without it for 1 (`"week"`), the unit alone. Day.js's
    // strings (and English's) have no weeks, English's are used for them.
    const text = unitWords(key + key, n, true, locale.name, true, "always");
    const phrase = /undefined/.test(text) ? `${n} week${n === 1 ? "" : "s"}` : text;

    return n === 1 ? phrase.replace(/\s*\p{Nd}+\s*/u, " ").trim() : phrase;
  };
  const weekdays = byDay ?? (freq === "weekly" ? [days[start.d]!] : undefined);
  const set = new Set((weekdays ?? []).map((code) => code.slice(-2)));
  const work = set.size === 5 && days.slice(1, 6).every((code) => set.has(code));
  const all = set.size === 7;
  const every = w.every;
  const out: string[] = [
    typeof every === "function"
      ? safely(
          () => String(every(interval, unit ?? freq[0]!.toUpperCase())),
          () => words.every as string
        )
      : every,
  ];
  const nameOf = (code: string) => {
    const n = parseInt(code, 10) || 0;
    const at = days.indexOf(code.slice(-2));
    const name = safely(
      () => named(locale.weekdays[at]),
      () => yuga.en.weekdays[at]!
    );

    return n ? `${ordinal(n)} ${name}` : name;
  };
  const hourly = freq === "hourly" || freq === "minutely" || freq === "secondly";
  const key = freq === "minutely" ? "m" : freq === "secondly" ? "s" : (unit ?? "h");

  if (freq === "weekly" && interval === 1 && work) out.push(w.weekday);
  else if (freq === "weekly" && interval === 1 && all) out.push(unitOf("d", 1));
  else out.push(...(interval === 1 ? [unitOf(key, 1)] : [unitOf(key, interval)]));

  if (weekdays && ((freq === "weekly" && !work && !all) || freq !== "weekly")) {
    out.push(w.on, join(weekdays.map(nameOf)));
  }

  if (byMonth)
    out.push(
      w.in,
      join(
        byMonth.map((month) =>
          safely(
            () => named(locale.months[month - 1]),
            () => yuga.en.months[month - 1]!
          )
        )
      )
    );
  if (byMonthDay) out.push(w.onThe, join(signed(byMonthDay)), w.dayOfMonth);
  if (byYearDay) out.push(w.onThe, join(signed(byYearDay)), w.dayOfYear);
  if (byWeekNo) out.push(w.inWeek, join(byWeekNo.map(String)));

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
    if (options?.zone !== false && start.$z) out.push(start.offsetName());
  } else if (minutes) out.push(w.atMinute, join(minutes.map(String)));
  else if (seconds) out.push(w.atSecond, join(seconds.map(String)));

  if (options?.start) out.push(w.startingFrom.replace("%s", date(start)));
  if (until) out.push(w.until, date(until));
  else if (count) out.push(w.for, String(count), count === 1 ? w.time : w.times);
  if (bySetPos) out.push(w.onThe, join(signed(bySetPos)), w.instance);
  if (weekStart !== "MO") out.push(w.weekStartsOn, nameOf(weekStart));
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
