import type { yuga } from "yugajs";
import { shortUnit } from "../internal.js";

/**
 * The field of each unit, in the order of the short units.
 */
const units = "y q M w d h m s ms us ns".split(" ");

/**
 * The fields of `get` and `set`: one of each unit, then those that are no unit.
 */
const names =
  "year quarter month weekOfYear day hour minute second millisecond microsecond nanosecond dayOfWeek dayOfYear localeWeek localeDayOfWeek".split(
    " "
  );

/**
 * The name of the field a unit (or a field's own name, in any case) reads and sets, `null` for an
 * unknown one. A field of an addon the factory lacks has a name too, the instance has no such
 * property.
 */
export const fieldOf = (uglyUnit: string | undefined): string | null => {
  // NOTE: perf, most are the field's own name.
  if (names.includes(uglyUnit!)) return uglyUnit!;

  const unit = <yuga.Unit.Short>shortUnit(uglyUnit);
  const lower = uglyUnit?.toLowerCase?.();

  return names[units.indexOf(unit)] ?? names.find((name) => name.toLowerCase() === lower) ?? null;
};
