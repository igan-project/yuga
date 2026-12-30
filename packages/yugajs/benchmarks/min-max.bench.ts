import dayjsMinMax from "dayjs/plugin/minMax.js";
import { describe, test } from "vitest";
import { minMax } from "yugajs/addons/min-max";
import { compare, fixtures, instances, libraries } from "./libraries.js";
import { valid } from "../tests/shared/valid.js";

const { yuga: base, dayjs } = libraries;
const { date, later, monthEnd } = fixtures;
const yuga = valid(base.with(minMax));

dayjs.extend(dayjsMinMax);

describe("Min, max and median", () => {
  // NOTE: Build both sets of instances before timing. Neither extreme comes first.
  const [yugaDate, dayjsDate] = instances(date, yuga);
  const [yugaLater, dayjsLater] = instances(later, yuga);
  const [yugaEnd, dayjsEnd] = instances(monthEnd, yuga);
  const yugaDates = [yugaDate, yugaLater, yugaEnd];
  const dayjsDates = [dayjsDate, dayjsLater, dayjsEnd];

  test(
    "min with an array",
    compare({
      yugajs: () => yuga.min(yugaDates),
      dayjs: () => dayjs.min(dayjsDates),
    })
  );

  test(
    "min with separate arguments",
    compare({
      yugajs: () => yuga.min(yugaDate, yugaLater, yugaEnd),
      dayjs: () => dayjs.min(dayjsDate, dayjsLater, dayjsEnd),
    })
  );

  test(
    "max with an array",
    compare({
      yugajs: () => yuga.max(yugaDates),
      dayjs: () => dayjs.max(dayjsDates),
    })
  );

  test(
    "max with separate arguments",
    compare({
      yugajs: () => yuga.max(yugaDate, yugaLater, yugaEnd),
      dayjs: () => dayjs.max(dayjsDate, dayjsLater, dayjsEnd),
    })
  );

  test(
    "median with an array",
    compare({
      yugajs: () => yuga.median(yugaDates),
    })
  );

  test(
    "median with separate arguments",
    compare({
      yugajs: () => yuga.median(yugaDate, yugaLater, yugaEnd),
    })
  );
});
