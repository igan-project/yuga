import utc from "dayjs/plugin/utc.js";
import { defineAddon } from "yugajs";
import { describe, test } from "vitest";
import { batch, dateFns, fixtures, instances, libraries } from "./libraries.js";

const { yuga, DateTime, dayjs, moment } = libraries;
const { TZDate, fromUnixTime } = dateFns;
const { date } = fixtures;
const extension = () => {};
const addon = defineAddon<undefined>(() => {});
const withExtension = yuga.with(addon);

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
      yugajs: () => withExtension.with(addon),
      dayjs: () => dayjs.extend(extension),
    })
  );

  test(
    "with (first install) (×100)",
    batch({
      // NOTE: A new addon every time, each makes a new factory.
      yugajs: () => yuga.with(defineAddon<undefined>(() => {})),
      dayjs: () => dayjs.extend(() => {}),
    })
  );

  test(
    "unix (×100)",
    batch({
      yugajs: () => yuga.unix(1715767230),
      dayjs: () => dayjs.unix(1715767230),
      luxon: () => DateTime.fromSeconds(1715767230),
      moment: () => moment.unix(1715767230),
      "date-fns": () => fromUnixTime(1715767230),
    })
  );
});
