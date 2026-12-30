import dayjsRound from "dayjs-plugin-round";
import utc from "dayjs/plugin/utc.js";
import { describe, test } from "vitest";
import { round } from "yugajs/addons/round";
import { compare, fixtures, libraries } from "./libraries.js";
import { valid } from "../tests/shared/valid.js";

const { yuga: base, dayjs } = libraries;
const { date, zone } = fixtures;

// NOTE: yugajs's `round` extension against Temporal's `ZonedDateTime#round` (the same results) and
// Day.js's `dayjs-plugin-round` (whole units, no increment). Away from a transition yugajs moves the
// epoch with arithmetic, across one it builds the wall clock (`set`) and resolves it with the
// cached offsets on either side of the transition.
const yuga = valid(base.with(round));

for (const plugin of [utc, dayjsRound]) dayjs.extend(plugin);

describe("Round", () => {
  const yugaUTC = yuga(date).utc();
  const yugaZoned = yuga.tz(date, zone);
  const yugaSystem = yuga(date);
  const dayjsUTC = dayjs(date).utc();
  const temporalUTC = yugaUTC.toTemporal();
  const temporalZoned = yugaZoned.toTemporal();
  // NOTE: 01:50 on the day Berlin springs forward, the next hour is 03:00: the slow path.
  const yugaTransition = yuga.tz("2024-03-31 01:50", zone);
  const temporalTransition = yugaTransition.toTemporal();

  test(
    "round to the hour in UTC",
    compare({
      yugajs: () => yugaUTC.round("hour"),
      dayjs: () => dayjsUTC.round("hour"),
      temporal: () => temporalUTC!.round("hour"),
    })
  );

  test(
    "round to 15 minutes in a time zone",
    compare({
      yugajs: () => yugaZoned.round(15, "minute"),
      temporal: () => temporalZoned!.round({ smallestUnit: "minute", roundingIncrement: 15 }),
    })
  );

  test(
    "round to 15 minutes in the system's time zone",
    compare({
      yugajs: () => yugaSystem.round(15, "minute"),
    })
  );

  test(
    "round to the hour across a DST change",
    compare({
      yugajs: () => yugaTransition.round("hour"),
      temporal: () => temporalTransition!.round("hour"),
    })
  );

  test(
    "round to the day in a time zone",
    compare({
      yugajs: () => yugaZoned.round("day"),
      temporal: () => temporalZoned!.round("day"),
    })
  );
});
