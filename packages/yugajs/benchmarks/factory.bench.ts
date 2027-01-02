import utc from "dayjs/plugin/utc.js";
import { defineAddon } from "yugajs";
import { locales } from "yugajs/addons/locales";
import { describe, test } from "vitest";
import { batch, dateFns, fixtures, instances, libraries } from "./libraries.js";
import { valid } from "../tests/shared/valid.js";

const { yuga, DateTime, dayjs, moment } = libraries;
const { TZDate } = dateFns;
const { date } = fixtures;
const extension = () => {};
const addon = defineAddon<undefined>({
  id: "addon",
  install() {},
});
const localized = valid(yuga.with(locales));
const withExtension = valid(yuga.with(addon));
const withExtensionDate = withExtension(fixtures.date);

dayjs.extend(utc);

describe("Factory", () => {
  const [yugaDate, dayjsDate, luxonDate, momentDate] = instances(date);

  test(
    "isYuga (×100)",
    batch({
      yugajs: () => yuga.isYuga(yugaDate),
      dayjs: () => dayjs.isDayjs(dayjsDate),
      luxon: () => DateTime.isDateTime(luxonDate),
      moment: () => moment.isMoment(momentDate),
    })
  );

  test(
    "isYuga of another value (×100)",
    batch({
      yugajs: () => yuga.isYuga(date),
      dayjs: () => dayjs.isDayjs(date),
      luxon: () => DateTime.isDateTime(date),
      moment: () => moment.isMoment(date),
    })
  );

  test(
    "create with options (×100)",
    batch({
      yugajs: () => yuga(date, { utc: true }),
      dayjs: () => dayjs(date, { utc: true }),
      luxon: () => DateTime.fromJSDate(date, { zone: "utc" }),
      moment: () => moment.utc(date),
      "date-fns": () => new TZDate(+date, "UTC"),
    })
  );

  test(
    "with (an addon installed already) (×100)",
    batch({
      yugajs: () => valid(withExtension.with(addon)),
      dayjs: () => dayjs.extend(extension),
    })
  );

  test(
    "with (first install) (×100)",
    batch({
      // NOTE: The root doesn't have the addon, so every call makes a new factory (its own class,
      // hooks and settings). Day.js changes its one global in place and makes nothing, there's no
      // equal of it. Defining the addon is out of the timed call, a new plugin function of Day.js
      // costs a closure only.
      yugajs: () => valid(yuga.with(addon)),
      dayjs: () => dayjs.extend(() => {}),
    })
  );

  // NOTE: Factories are immutable, so each of these makes a new one (its own class and hooks), the
  // factory's `locale` is async now (it loads the packs, none here), the call is what's timed.
  // The others have no equal: Day.js and Moment.js change their one global in place.
  test(
    "locale (a new factory) (×100)",
    batch({
      yugajs: () => localized.locale("fr"),
    })
  );

  test(
    "tz.default (a new factory) (×100)",
    batch({
      yugajs: () => yuga.tz.default("Asia/Tokyo"),
    })
  );

  // NOTE: an instance of a factory made by `with` is as fast as the root's (a derived class made
  // every method that creates an instance 35% slower).
  test(
    "add of an instance of a factory made by with (×100)",
    batch({
      root: () => yugaDate.add(1, "day").add(1, "month"),
      "with an addon": () => withExtensionDate.add(1, "day").add(1, "month"),
    })
  );

  test(
    "unix (×100)",
    batch({
      yugajs: () => yuga.unix(1715767230),
      dayjs: () => dayjs.unix(1715767230),
      luxon: () => DateTime.fromSeconds(1715767230),
      moment: () => moment.unix(1715767230),
      // NOTE: Not date-fns's `fromUnixTime`, it makes a native `Date` and no wrapper.
    })
  );
});
