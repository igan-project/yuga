import { defineAddon, type yuga as yugaType, type Addon } from "yugajs";
import { locales } from "yugajs/addons/locales";
import { intlName, intlTag } from "../locales/intl-name.js";

declare module "yugajs" {
  export namespace yuga {
    export interface ParseFormatOptions<Ids extends string = never> {
      /**
       * How to read the ambiguous numeric dates (`"03/04/2024"`): the order of the day, month and
       * year. The locale's own order by default (`Intl.DateTimeFormat#formatToParts`).
       */
      preferredOrder?: "MDY" | "DMY" | "YMD" | undefined;

      /**
       * The locale of the month, weekday and meridiem names, a registered locale or any BCP 47 tag.
       * The factory's locale by default.
       */
      locale?: string | undefined;
    }

    /**
     * What the parseFormat addon adds to the types of a factory that has it.
     */
    export interface AddonKinds<Ids extends string> {
      parseFormat: {
        Requires: Id;
        Factory: {
          /**
           * Guess the format of a date string (moment-parseformat's `parseFormat`): the tokens of
           * core's `format`, which `yugajs/addons/custom-parse-format` reads, so that `yuga(text,
           * format).format(format)` gives `text` back for a string with a date and no offset
           * (`yuga.parseZone` of `yugajs/addons/parse-zone` keeps an offset). `null` when nothing
           * in the string is date-like (and for text that isn't a string or a number).
           *
           * - Month, weekday and meridiem names are read in the locale (`options.locale`, the
           *   factory's one by default), ordinals too (`6th`).
           * - Numbers are guessed from their size and place, `"2014-09-04"` is `YYYY-MM-DD` and
           *   `"31/12/2013"` is `DD/MM/YYYY`. Dates that could be either order (`"03/04/2024"`)
           *   follow `options.preferredOrder`, the locale's order by default.
           * - A number with 年, 月 or 日 (or 号, 년, 월, 일) after it is that part, whatever the order
           *   (`"2024年1月4日"` is `YYYY[年]M[月]D[日]`).
           * - Other words are literals in brackets (`"Thursday at 9:20pm"` is `dddd [at] h:mma`), `T`
           *   between a date and a time stays as is.
           * - A number of 10 or 13 digits (with its `-`) is `X` or `x`, which
           *   `yugajs/addons/advanced-format` writes, core's `format` does not.
           * - A fraction of 1 or 2 digits is `S` or `SS`: `custom-parse-format` reads them, but
           *   `format` only writes `SSS`, so those strings do not round-trip.
           * - `null` too when a word stands between the numbers of a date and there is no month name
           *   (`"4 März 2026"` in English, `"2026-W14-2"`), other than the words of the locale's
           *   own long and medium dates (Spanish "de").
           * - Leftover numbers after a date are the hour, minutes and seconds in turn (`14h30` is
           *   `H[h]mm`).
           *
           * @example
           *   yuga.parseFormat("Thursday, February 6th, 2014 9:20pm"); // "dddd, MMMM Do, YYYY h:mma"
           *
           * @example
           *   yuga.parseFormat("04/03/2024", { preferredOrder: "DMY" }); // "DD/MM/YYYY"
           */
          parseFormat(
            text: string | number,
            options?: yugaType.ParseFormatOptions<Ids>
          ): string | null;
        };
      };
    }
  }
}

/**
 * One regex for the whole string, each alternative a kind of part (the capturing groups are in the
 * order of the destructuring in `parseFormat`): an epoch, a date of 3 numbers with the same
 * separator, a time (`h:mm`, `:ss`, `.SSS`), a date of 2 numbers that starts the text, of 8 digits,
 * a time with a dot after a space (`9.20`), an offset, any other number, and a word.
 */
const PARTS =
  /(?<!\d)(-?(?:\d{13}|\d{10}))(?!\d)|(?<!\d)(\d{1,4})([/.-])(\d{1,2})\3(\d{1,4})(?!\d)|(?<!\d)(\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?|^(\d{1,2})([/. -])(\d{1,4})(?=\s|$)|(?<!\d)(\d{4})(\d{2})(\d{2})(?!\d)|(?<=\s)(\d{1,2})\.(\d{2})(?!\d)|[+-](?:0\d|1[0-4])(:?)[0-5]\d(?!\d)|\d+|\p{L}+/gu;

/**
 * The next character that may still change the lower case of the text before it (Greek's final
 * sigma looks past dots and marks for a letter).
 */
const REACH = /\P{Case_Ignorable}/gu;

/**
 * A number right before a position (spaces, commas and dots between).
 */
const AFTER_NUMBER = /(?<=\d[\s,.]*)/y;

/**
 * The character after a number that says what it is in Chinese, Japanese and Korean: a year (the
 * 1st group), a month (the 2nd) or a day, with one space at most.
 */
const MARK = /\s?(?:([年년])|([月월](?![曜요]))|[日号號일](?![曜요]))/y;

/**
 * Text between the parts, a `[` is a literal in brackets (`"[[]"`), the format has no other way.
 */
const literal = (text: string) => text.replace(/\[/g, "[[]");

/**
 * `D` for `4`, `DD` for `04` (`D` for `15`, it formats the same).
 */
const pad = (digits: string, token: string, long?: boolean) =>
  digits.length > 1 && (long || digits[0] === "0") ? token + token : token;

/**
 * The tokens of the numbers of a date, in the order of the letters (`"DMY"`): `YYYY` or `YY`, or
 * `M` and `D` in the size of the digits. Moment-parseformat's inference too: a number of 2 digits
 * next to one of 1 digit (`4/12`) is unpadded, the format reads `4/1` as well.
 */
const dateOf = (letters: string, numbers: string[], separator: string) =>
  numbers
    .map((digits, at) => {
      const other = numbers.find((_, index) => index !== at && letters[index] !== "Y") ?? "00";

      return letters[at] === "Y"
        ? digits.length > 2
          ? "YYYY"
          : "YY"
        : digits.length < 2 || (other.length < 2 && digits[0] !== "0" && other !== "0")
          ? letters[at]!
          : letters[at]! + letters[at]!;
    })
    .join(separator);

/**
 * Whether a part of a format is the number of a year, month or day.
 */
const isDate = (part: string) => /^[YMD]/.test(part);

type Id = "parseFormat" | "locales";

/**
 * Moment.js's `moment.parseFormat` plugin: `yuga.parseFormat("Thursday, February 6th, 2014
 * 9:20pm")` is `"dddd, MMMM Do, YYYY h:mma"`.
 *
 * ```ts
 * import { parseFormat } from "yugajs/addons/parse-format";
 *
 * yuga.with(parseFormat);
 * yuga.parseFormat("2014-09-04T01:20:28+02:00"); // "YYYY-MM-DDTHH:mm:ssZ"
 * ```
 */
export const parseFormat: Addon<undefined, Id> = defineAddon<undefined, Id>({
  id: "parseFormat",
  requires: [locales],
  install({ yuga }) {
    // NOTE: perf, the words of a locale's own long and medium dates, built once, and only for a
    // word between the numbers of a date.
    const cache = new WeakMap<object, string[]>();

    yuga.parseFormat = (input, options) => {
      const { preferredOrder, locale } = options ?? {};
      const text = `${input}`;
      const data = yuga.$.localeOf({ locale });
      const regex = new RegExp(PARTS);
      // NOTE: The parts of the format and the text between them. The numbers that can't be placed
      // yet (by their index in `parts`) are placed when all the text is read.
      const parts: string[] = [];
      const free: number[] = [];
      // NOTE: Any other string is no option.
      let order: string | undefined =
        preferredOrder === "MDY" || preferredOrder === "DMY" || preferredOrder === "YMD"
          ? preferredOrder
          : undefined;
      let names: Map<string, string> | undefined;
      let longest: string[] = [];
      // NOTE: The last search of `REACH` and where it started.
      let reach: RegExpExecArray | null = null;
      let reachFrom = Infinity;
      let named = -1;
      // NOTE: A number that is a month by the character after it.
      let numbered = -1;
      // NOTE: Where a mark after a space is, it isn't read as a weekday ("4 日").
      let spaced = -1;
      // NOTE: A day by the mark after it.
      let dayAt = -1;
      let year = -1;
      let day = false;
      let dated = false;
      // NOTE: Whether an offset (or `Z`) can follow: a time, an hour or a time zone name
      // (`GMT-0700`), right after it.
      let after = false;
      // NOTE: Whether a meridiem came before the time (Japanese "午後9:20").
      let before = false;
      // NOTE: How many of the clock fields `Hms` an explicit time has placed.
      let clock = 0;
      let last = 0;
      let match;

      // NOTE: The parts `Intl` writes 1970-01-01 in, in the locale.
      const partsOf = (dateStyle?: "long" | "medium") =>
        new Intl.DateTimeFormat(intlName(intlTag(data)), {
          calendar: "gregory",
          dateStyle,
        }).formatToParts(0);
      // NOTE: perf, the order of the locale is only built for the dates that need it.
      const orderOf = (): string =>
        (order ??= partsOf()
          .map(({ type }) => ({ year: "Y", month: "M", day: "D" })[<"day">type] ?? "")
          .join(""));
      // NOTE: The token and length of the name (of a month, a weekday or a meridiem) the text has at
      // a position, case-insensitive. The locale's names are built once, longest first: a name has
      // the first token it's given (Spanish "mar" is a month), names with spaces ("a. m.", Hebrew's
      // "יום א׳") and dots ("janv.") are read whole, and a name is not the start of a longer word.
      const nameAt = (at: number): [token: string, length: number] | undefined => {
        if (!names) {
          const map = (names = new Map<string, string>());
          const add = (list: readonly string[] | undefined, token: string, length?: number) => {
            // NOTE: The first letters of long weekdays are common words ("we", "sun"), a name of
            // them is only read next to a date part.
            if (length && token[0] === "d") token += "?";

            for (const name of list ?? []) {
              const key = name.slice(0, length).toLowerCase().replace(/\s/g, " ");

              if (key && !map.has(key)) map.set(key, token);
            }
          };
          const { months, monthsShort, $months, $monthsShort } = data;
          const { weekdays, weekdaysShort, weekdaysMin } = data;

          add(months, "MMMM");
          add($months, "MMMM");
          add(weekdays, "dddd");
          add(monthsShort ?? months, "MMM", monthsShort ? undefined : 3);
          add($monthsShort, "MMM");
          add(weekdaysShort ?? weekdays, "ddd", weekdaysShort ? undefined : 3);
          add(weekdaysMin ?? weekdays, "dd", weekdaysMin ? undefined : 2);
          for (let hour = 24; hour--;) {
            for (const lowercase of [false, true]) {
              add(
                [
                  data.meridiem
                    ? data.meridiem(hour, 0, lowercase)
                    : (hour < 12 ? "AM" : "PM")[lowercase ? "toLowerCase" : "toUpperCase"](),
                ],
                "A"
              );
            }
          }
          longest = [...map.keys()].toSorted((a, b) => b.length - a.length);
        }

        // NOTE: perf, only as much text as a name and the character after it can reach (not half of
        // it), and past the dots and marks only the character `REACH` finds, a copy of all the text
        // for every part makes long text quadratic. The search is kept for the positions before what
        // it found, a long run of marks is read once.
        let to = at + (longest[0]?.length ?? 0) + 1;
        if (text.codePointAt(to - 1)! > 0xffff) to++;
        if (to < reachFrom || (reach && to > reach.index)) {
          REACH.lastIndex = reachFrom = to;
          reach = REACH.exec(text);
        }
        // NOTE: Every kind of space is the same (`Intl` writes "p.\u00A0m." and "9:20\u202Fpm").
        const rest = (text.slice(at, to) + (reach?.[0] ?? "")).toLowerCase().replace(/\s/g, " ");
        const key = longest.find(
          (name) => rest.startsWith(name) && !/^\p{L}/u.test(rest.slice(name.length))
        );

        return key === undefined ? undefined : [names.get(key)!, key.length];
      };
      // NOTE: Whether a number or a month name is right after a name (or a number right before it).
      const near = (at: number, length: number) =>
        ((AFTER_NUMBER.lastIndex = at), AFTER_NUMBER.test(text)) ||
        /^[\s,.]*\d/.test(text.slice(at + length)) ||
        nameAt(at + length + /^[\s,.]*/.exec(text.slice(at + length))![0].length)?.[0][0] === "M";
      // NOTE: The meridiem after a position (and the space before it): what it is in the format and
      // how much text it takes. `A` is the locale's name for the afternoon in capitals, `a` in
      // lowercase (they're the same where the locale has no case).
      const meridiem = (at: number): [string, number] | undefined => {
        const rest = text.slice(at);
        const space = rest.length - rest.trimStart().length;
        const found = nameAt(at + space);
        const name = rest.slice(space, space + (found?.[1] ?? 0));

        return found?.[0] === "A"
          ? [
              rest.slice(0, space) +
                (name === name.toLowerCase() && name !== name.toUpperCase() ? "a" : "A"),
              space + found[1],
            ]
          : undefined;
      };

      while ((match = regex.exec(text))) {
        const [
          all,
          epoch,
          a,
          separator,
          b,
          c,
          h,
          ,
          s,
          ms,
          p,
          divider,
          q,
          y,
          month,
          date,
          dh,
          ,
          zone,
        ] = <string[]>match;
        const end = match.index + all!.length;
        // NOTE: Right after the previous part, with only space between.
        const around = after && !text.slice(last, match.index).trim();
        let part = all!;

        parts.push(literal(text.slice(last, match.index)));
        after = false;

        if (epoch) {
          part = /\d{13}/.test(epoch) ? "x" : "X";
        } else if (b) {
          // NOTE: A year first (past 31 or more than 2 digits) is `YMD`, a day first (past 12) is
          // `DMY`, a day second is `MDY`. The order says for the rest, with a year last the month is
          // first only for `MDY` (moment-parseformat's).
          part = dateOf(
            a!.length > 2 ||
              +a! > 31 ||
              (+b < 13 && +c! < 32 && c!.length < 3 && orderOf()[0] === "Y")
              ? "YMD"
              : +a! > 12
                ? "DMY"
                : +b > 12
                  ? "MDY"
                  : c!.length > 2 || +c! > 31
                    ? orderOf()[0] === "M"
                      ? "MDY"
                      : "DMY"
                    : orderOf(),
            [a!, b, c!],
            separator!
          );
          dated = true;
          year = parts.length;
        } else if (q) {
          // NOTE: A month and a year ("03/15", "12-83"), a day first (past 12) is a day and a month.
          const letters =
            q.length > 2 || (+p! < 13 && +q > 12)
              ? "MY"
              : +p! > 12
                ? "DM"
                : orderOf().replace("Y", "");

          part = dateOf(letters, [p!, q], divider!);
          dated = true;
          if (letters === "MY") year = parts.length;
        } else if (y) {
          // NOTE: 8 digits are a date only when they could be one.
          if (+month! > 0 && +month! < 13 && +date! > 0 && +date! < 32) {
            part = "YYYYMMDD";
            dated = true;
          }
        } else if (h) {
          const meridian = meridiem(end);

          // NOTE: ISO's hours (after a `T`, or with a fraction of a second) have 2 digits.
          part = `${pad(h, meridian || before ? "h" : "H", !!ms || text[match.index - 1] === "T")}:mm${s ? ":ss" : ""}${ms ? "." + "S".repeat(ms.length) : ""}${meridian?.[0] ?? ""}`;
          regex.lastIndex = end + (meridian?.[1] ?? 0);
          before = false;
          after = true;
          clock = Math.max(clock, s ? 3 : 2);
        } else if (dh) {
          part = `${pad(dh, "H")}.mm`;
          after = true;
          clock = Math.max(clock, 2);
        } else if (zone !== undefined) {
          // NOTE: Not right after a time, it's the sign of a number (`-2018`), read again from there.
          if (around) {
            part = zone ? "Z" : "ZZ";
          } else {
            part = all![0]!;
            regex.lastIndex = match.index + 1;
          }
        } else if (/^\d/.test(all!)) {
          const quote = text[match.index - 1] === "'";
          const ordinal = `${data.ordinal(+all!)}`.replace(/^\[|]$/g, "");
          const suffix = ordinal.slice(`${+all!}`.length);
          const meridian = meridiem(end);
          MARK.lastIndex = end;
          let mark = all!.length < 3 ? MARK.exec(text) : null;

          // NOTE: After a space, 月 and 日 can be short weekdays ("5/13 月"): a month only when there
          // is none yet, a day only after a month by its number.
          if (mark && mark[0].length > 1 && !mark[1]) {
            if (mark[2] ? dated || named > -1 || numbered > -1 : day || numbered < 0) mark = null;
            else spaced = end + 1;
          }

          if (all!.length === 4 || (quote && all!.length === 2)) {
            part = all!.length === 4 ? "YYYY" : "YY";
            year = parts.length;
          } else if (
            all!.length < 3 &&
            all![0] !== "0" &&
            /\p{L}/u.test(suffix) &&
            text.slice(end, end + suffix.length).toLowerCase() === suffix.toLowerCase()
          ) {
            part = "Do";
            day = true;
            regex.lastIndex = end + suffix.length;
          } else if (mark?.[2]) {
            part = pad(all!, "M");
            numbered = parts.length;
          } else if (mark && !mark[1]) {
            part = pad(all!, "D");
            day = true;
            dayAt = parts.length;
          } else if (mark && all!.length === 2) {
            part = "YY";
            year = parts.length;
          } else if (all!.length < 3 && meridian) {
            part = pad(all!, "h") + meridian[0];
            regex.lastIndex = end + meridian[1];
            after = true;
          } else if (all!.length < 3) {
            free.push(parts.length);
            after = true;
          }
        } else {
          // NOTE: A name right after a number is a unit (Japanese "5月", "15日"), not a name, and a
          // lone mark of a month or a day after a space too ("4 日").
          const unit =
            /\d$/.test(text.slice(match.index - 1, match.index)) || match.index === spaced;
          const found = unit ? undefined : nameAt(match.index);

          // NOTE: A weekday right after the mark of a number ("4日星期四") is read on its own.
          if (
            unit &&
            /^[年月日号號년월일]./.test(all!) &&
            nameAt(match.index + 1)?.[0][0] === "d"
          ) {
            part = `[${all![0]}]`;
            regex.lastIndex = match.index + 1;
          } else if (
            found &&
            found[0] !== "A" &&
            (found[0].at(-1) !== "?" || near(match.index, found[1]))
          ) {
            part = found[0].replace("?", "");
            regex.lastIndex = match.index + found[1];
            if (part[0] === "M" && named < 0) named = parts.length;
          } else if (found && /^\s*\d/.test(text.slice(match.index + found[1]))) {
            part = meridiem(match.index)![0];
            regex.lastIndex = match.index + found[1];
            before = true;
          } else if (all === "Z" && around) {
            part = "Z";
          } else if (all === "T" && /\d/.test(text[end] ?? "")) {
            part = "T";
          } else {
            part = `[${all}]`;
            after = true;
          }
        }

        parts.push(part);
        last = regex.lastIndex;
      }

      parts.push(literal(text.slice(last)));

      // NOTE: The date is whole with the day and a month that is known, the numbers left are a time.
      // A day alone doesn't say so ("2024 3 15日").
      dated ||= day && (numbered > -1 || (dayAt > -1 && named > -1));

      // NOTE: A month by its number places the other numbers as a month name does.
      const monthAt = named > -1 ? named : numbered;

      // NOTE: The numbers left, with what is known now. After a complete date, an hour. With a month
      // name the day (before it, or the first after it when more follows, a year or not), then the
      // year, and an hour for the rest. Without one, a year with the month (`05 2015`) and an hour.
      for (const [n, at] of free.entries()) {
        const digits = parts[at]!;
        let letter: string | undefined;

        // NOTE: A number before an hour's mark is one ("3月 9時"), the mark is the next match (`[時]`).
        if (/^\s?\[?[時时시点]/.test(parts[at + 1]! + (parts[at + 2] ?? ""))) {
          letter = "Hms"[clock++];
        } else if (dayAt > -1 && monthAt < 0 && !dated) {
          // NOTE: The day is known, the first number before it or next to the year is the month.
          letter =
            !n && +digits && +digits < 13 && (at < dayAt || year > -1) ? "M" : "Hms"[clock++];
        } else if (dated || (monthAt > -1 && day && year > -1)) {
          letter = "Hms"[clock++];
        } else if (monthAt > -1) {
          // NOTE: After a month by its number, what can be a day is one ("3月15").
          if (
            !day &&
            (at < monthAt ||
              n < free.length - 1 ||
              year > at ||
              digits.length < 2 ||
              (named < 0 && +digits < 32))
          ) {
            letter = "D";
            day = true;
          } else if (year < 0 && digits.length > 1) {
            letter = "Y";
            year = at;
          } else {
            letter = "Hms"[clock++];
          }
        } else if (year > -1) {
          letter = (free.length > 1 ? orderOf().replace("Y", "") : +digits > 12 ? "D" : "M")[n];
        } else {
          letter = "Hms"[clock++];
        }

        // NOTE: Minutes and seconds have 2 digits.
        if (letter) parts[at] = letter === "Y" ? "YY" : pad(digits, letter, letter > "a");
      }

      // NOTE: A word between the numbers of a date with no month name can be a month of another
      // language or a unit ("4 März 2026", "2026-W14-2"), the numbers would be read wrong.
      const words =
        named < 0 &&
        parts
          .slice(parts.findIndex(isDate), parts.findLastIndex(isDate))
          .join("")
          .match(/(?<=\[)\p{L}+/gu);

      if (words) {
        let known = cache.get(data);

        if (!known) {
          // NOTE: `formats` is typed by `localized-format`, which this addon doesn't need.
          const { formats } = <{ formats?: { LL?: string; ll?: string } }>data;
          // NOTE: A month's name is left out (the names are read on their own, one of the sample
          // month would pass as a word), a month written with a number isn't (Korean "1월").
          const written = (["long", "medium"] as const).map((dateStyle) =>
            partsOf(dateStyle)
              .map(({ type, value }) => (type === "month" && !/\d/.test(value) ? " " : value))
              .join("")
          );

          // NOTE: Of a locale's own templates, the tokens go, the words in brackets stay whole.
          const own = [formats?.LL, formats?.ll].map((template) =>
            template?.replace(/\[([^\]]*)]|Do|[YMDd]+/g, " $1 ")
          );

          known =
            [...own, ...written]
              .join(" ")
              .toLowerCase()
              .match(/\p{L}+/gu) ?? [];
          cache.set(data, known);
        }

        if (words.some((word) => !known.includes(word.toLowerCase()))) return null;
      }

      const format = parts.join("");

      // NOTE: Brackets and `T` don't make a date.
      return /[A-Za-z]/.test(format.replace(/\[[^\]]*]|T/g, "")) ? format : null;
    };
  },
});
