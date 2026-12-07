import utc from "dayjs/plugin/utc.js";
import { describe, test } from "vitest";
import { batch, dateFns, fixtures, libraries } from "./libraries.js";

const { yuga, DateTime, dayjs, moment } = libraries;
const { TZDate, fromUnixTime } = dateFns;
const { date } = fixtures;
const extension = () => {};

dayjs.extend(utc);

describe("Factory", () => {
  const yugaDate = yuga(date);
  const dayjsDate = dayjs(date);
  const luxonDate = DateTime.fromJSDate(date);
  const momentDate = moment(date);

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
    "extend (installed already) (×100)",
    batch({
      yugajs: () => yuga.extend(extension),
      dayjs: () => dayjs.extend(extension),
    })
  );

  test(
    "extend (first install) (×100)",
    batch({
      // NOTE: A new extension every time, each is installed once.
      yugajs: () => yuga.extend(() => {}),
      dayjs: () => dayjs.extend(() => {}),
    })
  );

  test(
    "plug (first install) (×100)",
    batch({
      yugajs: () => yuga.plug(() => {}),
    })
  );

  test(
    "plug (installed already) (×100)",
    batch({
      yugajs: () => yuga.plug(extension),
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
