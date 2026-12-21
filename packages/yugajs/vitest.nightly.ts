// NOTE: The time zones and "now"s of the nightly run (`vitest.nightly.config.ts`), from the night's
// date alone, so a night is replayed by passing its date. Tested in `tests/ci/nightly.test.ts`.
import { timeZone } from "./vitest.unit.ts";

/**
 * The time zones of the nightly run, and what each one covers.
 */
export const zones: Readonly<Record<string, string>> = {
  "America/New_York": "every other run's zone, US DST at 02:00",
  UTC: "no offset and no DST (most CI machines)",
  "Asia/Kolkata": "a half-hour offset (+05:30), no DST",
  "Australia/Lord_Howe": "a 30-minute DST (+10:30/+11), southern hemisphere",
  "Pacific/Kiritimati": "the latest offset (+14), no DST",
  "Pacific/Pago_Pago": "the earliest offset in use (−11), no DST",
  "America/Santiago": "DST at midnight: a day that starts at 01:00, southern hemisphere",
  "Europe/Dublin": "negative DST (winter is the DST of the time zone database)",
  "Africa/Casablanca": "negative DST, paused for Ramadan (four transitions a year)",
  "Pacific/Chatham": "a 45-minute offset (+12:45/+13:45)",
  "Antarctica/Troll": "a 2-hour DST (+00/+02)",
};

/**
 * A "now" of a run: its name (in the project's name) and its instant (`YUGA_NOW`). The name is the
 * same every night (no date), so the JUnit reports' history of each test builds up.
 */
export interface Now {
  readonly name: string;
  readonly instant: string;
}

/**
 * The nearest offset change of each direction around an instant, within a year.
 */
export interface Transitions {
  /**
   * The first instant after a gap (the offset grows: spring forward).
   */
  readonly forward: Temporal.ZonedDateTime | null;
  /**
   * The first instant after a repeat (the offset shrinks: fall back).
   */
  readonly back: Temporal.ZonedDateTime | null;
}

const year = 366 * 24 * 3_600_000;

/**
 * The night as a number, `YYYYMMDD`: the seeds and the hour of the "now"s come from it.
 */
export function nightBase(night: Temporal.PlainDate): number {
  return night.year * 10_000 + night.month * 100 + night.day;
}

/**
 * `YYYY-MM-DD`, an existing date, or null.
 */
export function parseNight(text: string): Temporal.PlainDate | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;

  try {
    return Temporal.PlainDate.from(text, { overflow: "reject" });
  } catch {
    return null;
  }
}

/**
 * The offset change of each direction nearest to `around` (the later one on a tie).
 */
export function transitionsAround(zone: string, around: Temporal.Instant): Transitions {
  const start = around.toZonedDateTimeISO(zone);
  const found: Temporal.ZonedDateTime[] = [];

  const directions: ReadonlyArray<"previous" | "next"> = ["previous", "next"];

  for (const direction of directions) {
    let current: Temporal.ZonedDateTime | null = start;

    // NOTE: Four a year at most (Casablanca), so 6 reach a year on each side.
    for (let index = 0; index < 6; index++) {
      current = current.getTimeZoneTransition(direction);

      if (!current || Math.abs(current.epochMilliseconds - around.epochMilliseconds) > year) break;

      found.push(current);
    }
  }

  const nearest = (sign: number) =>
    found
      .filter((transition) => Math.sign(change(transition)) === sign)
      .reduce<Temporal.ZonedDateTime | null>((best, transition) => {
        if (!best) return transition;

        const distance = Math.abs(transition.epochMilliseconds - around.epochMilliseconds);
        const bestDistance = Math.abs(best.epochMilliseconds - around.epochMilliseconds);

        return distance < bestDistance ||
          (distance === bestDistance && transition.epochMilliseconds > best.epochMilliseconds)
          ? transition
          : best;
      }, null);

  return { forward: nearest(1), back: nearest(-1) };
}

/**
 * How much the offset changes at a transition, in nanoseconds.
 */
function change(transition: Temporal.ZonedDateTime): number {
  return transition.offsetNanoseconds - transition.subtract({ nanoseconds: 1 }).offsetNanoseconds;
}

/**
 * A "now" from its name and instant.
 */
function now(name: string, instant: Temporal.Instant): Now {
  return { name, instant: instant.toString({ fractionalSecondDigits: 3 }) };
}

/**
 * The "now"s of a time zone on a night, by name:
 *
 * - `day-0`: the night (`day-0` to `day-6`, 7 days from it, in `timeZone`, every other run's), at an
 *   hour and minute the night picks.
 * - `year-end`: 23:59:59.999 on December 31 of the night's year.
 * - `leap-day`: noon on February 29 of the night's year, or of the next leap year.
 * - `forward`: just after the nearest spring forward (a minute after the gap, or the start of the day
 *   when the gap is at midnight), and `back`: inside the repeated hour of the nearest fall back
 *   (halfway through its second pass). Neither in a time zone without transitions.
 */
export function nightlyNows(zone: string, night: Temporal.PlainDate): Now[] {
  const base = nightBase(night);
  const first = night
    .toZonedDateTime("UTC")
    .toInstant()
    .add({ hours: base % 24, minutes: base % 60 });
  const nows = Array.from({ length: zone === timeZone ? 7 : 1 }, (_, index) =>
    now(`day-${index}`, first.add({ hours: 24 * index }))
  );
  const local = (date: Temporal.PlainDate, time: Temporal.PlainTime) =>
    date.toZonedDateTime({ timeZone: zone, plainTime: time }).toInstant();
  let leap = night.year;

  while (!Temporal.PlainDate.from({ year: leap, month: 1, day: 1 }).inLeapYear) leap++;

  nows.push(
    now(
      "year-end",
      local(night.with({ month: 12, day: 31 }), new Temporal.PlainTime(23, 59, 59, 999))
    ),
    now("leap-day", local(new Temporal.PlainDate(leap, 2, 29), new Temporal.PlainTime(12)))
  );

  const { forward, back } = transitionsAround(zone, first);

  if (forward)
    nows.push(
      now(
        "forward",
        forward.equals(forward.startOfDay())
          ? forward.toInstant()
          : forward.toInstant().add({ minutes: 1 })
      )
    );

  if (back) nows.push(now("back", back.toInstant().add({ nanoseconds: -change(back) / 2 })));

  return nows;
}
