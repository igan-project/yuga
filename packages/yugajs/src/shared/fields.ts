import type { yuga } from "yugajs";
import { shortUnit } from "../internal.js";

/**
 * The field of each unit, as `get` and `set` name it.
 */
const unitFields: Partial<Record<yuga.Unit.Short, string>> = {
  y: "year",
  q: "quarter",
  M: "month",
  w: "weekOfYear",
  d: "day",
  h: "hour",
  m: "minute",
  s: "second",
  ms: "millisecond",
  us: "microsecond",
  ns: "nanosecond",
};

/**
 * The fields of `get` and `set` that are no unit, by their lower case names.
 */
const otherFields: Record<string, string> = Object.setPrototypeOf(
  {
    dayofweek: "dayOfWeek",
    dayofyear: "dayOfYear",
    weekofyear: "weekOfYear",
    localeweek: "localeWeek",
    localedayofweek: "localeDayOfWeek",
  },
  null
);

/**
 * The name of the field a unit (or a field's own name, in any case) reads and sets, `null` for an
 * unknown one. A field of an addon the factory lacks has a name too, the instance has no such
 * property.
 */
export const fieldOf = (uglyUnit: string | undefined): string | null => {
  const unit = shortUnit(uglyUnit);

  return unit ? unitFields[unit]! : (uglyUnit && otherFields[uglyUnit.toLowerCase()]) || null;
};

/**
 * The property of an object or of a prototype of it, `undefined` when it has none: what an addon
 * that overrides a getter reads the one before from, without calling it.
 */
export const propertyOf = (target: object, name: string): PropertyDescriptor | undefined => {
  for (let at: object | null = target; at; at = Object.getPrototypeOf(at)) {
    const property = Object.getOwnPropertyDescriptor(at, name);

    if (property) return property;
  }

  return undefined;
};
