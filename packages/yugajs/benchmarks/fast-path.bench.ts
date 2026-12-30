import { bounds } from "yugajs/addons/bounds";
import { describe, test } from "vitest";
import { iso } from "yugajs/addons/iso";
import { batch, fixtures, libraries } from "./libraries.js";
import { valid } from "../tests/shared/valid.js";

const { yuga: base } = libraries;
const { date, later } = fixtures;

// NOTE: yugajs only, with `iso` installed (apart from the other files, which run on core): its hooks
// only read strings, a number, a `Date` and nothing keep core's fast path.
const yuga = valid(base.with(iso, bounds));

describe("Fast path with the iso extension", () => {
  const yugaDate = yuga(date);
  const timestamp = +date;
  const laterTimestamp = +later;

  test(
    "create from a timestamp (×100)",
    batch({
      yugajs: () => yuga(timestamp),
    })
  );

  test(
    "create from a Date (×100)",
    batch({
      yugajs: () => yuga(date),
    })
  );

  test(
    "create now (×100)",
    batch({
      yugajs: () => yuga(),
    })
  );

  test(
    "isBefore a timestamp (×100)",
    batch({
      yugajs: () => yugaDate.isBefore(laterTimestamp),
    })
  );
});
