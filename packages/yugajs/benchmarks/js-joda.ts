import * as jsJodaCore from "@js-joda/core";
import { Locale } from "@js-joda/locale";
import "@js-joda/locale_en-us";
import "@js-joda/locale_fr";
import "@js-joda/timezone";

/**
 * NOTE: js-joda is `@js-joda/core` with `@js-joda/timezone` for IANA time zones, and
 * `@js-joda/locale` with the prebuilt data of only the locales the benchmarks use (en-US and
 * French). Its date is a `ZonedDateTime`, in `ZoneId.SYSTEM` for the system's time zone. Its
 * formatters, zones and locales are objects built once, the way its users keep them, its benchmarks
 * build them outside of the benchmarked functions. It throws on bad input and has no invalid
 * instance, its benchmarks leave those cases out.
 *
 * NOTE: A module of its own, imported by the parsing, display and time zone benchmarks only, so the
 * other files don't load its time zone database and locale data.
 */
export const jsJoda: typeof jsJodaCore & { Locale: typeof Locale } = { ...jsJodaCore, Locale };

/**
 * Js-joda's `ZonedDateTime` of a date, in the system's time zone.
 */
export const jsJodaInstance = (value: Date): jsJodaCore.ZonedDateTime =>
  jsJodaCore.ZonedDateTime.ofInstant(
    jsJodaCore.Instant.ofEpochMilli(+value),
    jsJodaCore.ZoneId.SYSTEM
  );
