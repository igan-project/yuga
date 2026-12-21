import { defineAddon, type yuga, type Addon } from "yugajs";

declare module "yugajs" {
  export namespace yuga {
    export interface ExpandableParsable {
      /**
       * A wall-clock date and time, read in the instance's time zone.
       *
       * Available with `yugajs/addons/plain-date-support`.
       */
      plainDateTime: Temporal.PlainDateTime;
      /**
       * A wall-clock date at midnight, read in the instance's time zone.
       *
       * Available with `yugajs/addons/plain-date-support`.
       */
      plainDate: Temporal.PlainDate;
    }
  }
}

/**
 * The epoch milliseconds of a plain date (at midnight) or date and time in a time zone (`undefined`
 * is the system's), read by core's `yuga.$.fromWall` the same as any wall clock: an earlier or
 * later time where it is skipped or repeated, years 0-99 as written, and wall clocks past the last
 * (or before the first) UTC day that are still in the range in that time zone.
 */
const parse = (
  factory: yuga.Factory,
  { parsable }: yuga.Config,
  timeZone: string | undefined
): number => {
  // NOTE: The fields of other calendars (Hebrew, …) aren't the ISO wall clock.
  const {
    year,
    month,
    day,
    hour = 0,
    minute = 0,
    second = 0,
    millisecond = 0,
  } = <Temporal.PlainDateTime>(
    ((<Temporal.PlainDateTime>parsable).calendarId === "iso8601"
      ? parsable
      : (<Temporal.PlainDateTime>parsable).withCalendar("iso8601"))
  );

  return factory.$.fromWall([year, month - 1, day, hour, minute, second, millisecond], timeZone);
};

/**
 * Adds `Temporal.PlainDate` and `Temporal.PlainDateTime` parsables, read in the instance's time
 * zone (any calendar). Without it they are invalid. `Temporal.ZonedDateTime` and `Temporal.Instant`
 * are read by core.
 */
export const plainDateSupport: Addon<undefined> = defineAddon<undefined>((_, __, factory) => {
  const handler = {
    parse: (config: yuga.Config, timeZone: string | undefined) => parse(factory, config, timeZone),
  };

  factory.$.handlers.set(Temporal.PlainDateTime, handler);
  factory.$.handlers.set(Temporal.PlainDate, handler);
});
