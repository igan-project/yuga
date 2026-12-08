import { Yuga, yuga } from "yugajs";
import { duration } from "yugajs/plugin/duration";
import { inspect } from "node:util";
import { describe, expect, it } from "vitest";

// NOTE: The bundle is minified (`minify: true`), which renames every variable, function and class,
// and each name below is one an app reads: the property of an object or a class, what `inspect` and
// `String` print, the text of an error. What the minifier renames and the tests of `src` can't see:
//
// - `yuga.name` is `"G"` (a function's name is only for stack traces, nothing depends on it).
// - Classes keep their names (`keepNames` of `tsdown.config.ts`): `constructor.name` is the same in
//   the bundle as in the source, rather than a letter that changes with every build.

const instance = yuga.utc("2024-05-15T10:20:30.040");

// NOTE: Before a test installs an extension or plugin, core's own.
const statics = Object.getOwnPropertyNames(yuga);
const methods = Object.getOwnPropertyNames(Yuga.prototype);

describe("Names the minifier keeps", () => {
  it("should inspect readably", () => {
    expect(inspect(instance)).toBe("Yuga<2024-05-15T10:20:30.040+00:00 UTC>");
    expect(inspect(yuga.tz("2024-05-15 10:20:30.040", "Asia/Kolkata"))).toBe(
      "Yuga<2024-05-15T10:20:30.040+05:30 Asia/Kolkata>"
    );
    expect(inspect(yuga("garbage"))).toMatch(/^Yuga<Invalid Date .+>$/);
    expect(inspect({ at: instance })).toBe("{ at: Yuga<2024-05-15T10:20:30.040+00:00 UTC> }");
  });

  it("should convert to a string like a Date", () => {
    expect(String(instance)).toMatch(/^Wed May 15 2024 10:20:30 GMT\+0000 \(.+\)$/);
    expect(`${instance}`).toBe(instance.toString());
    expect(String(yuga("garbage"))).toBe("Invalid Date");
    expect(JSON.stringify({ at: instance })).toBe('{"at":"2024-05-15T10:20:30.040Z"}');
    expect(JSON.stringify(yuga("garbage"))).toBe("null");
  });

  it("should be a plain object to Object.prototype.toString", () => {
    // NOTE: Recorded as it is, there's no `Symbol.toStringTag`.
    expect(Object.prototype.toString.call(instance)).toBe("[object Object]");
    expect(Yuga.prototype[Symbol.toStringTag as never]).toBeUndefined();
  });

  it("should keep the name of the class", () => {
    expect(instance.constructor.name).toBe("Yuga");
    expect(Yuga.name).toBe("Yuga");
    expect(instance.constructor).toBe(Yuga);
    expect(instance instanceof Yuga).toBe(true);
    expect(yuga.isYuga(instance)).toBe(true);
  });

  it("should keep the name of the duration's class", () => {
    yuga.plug(duration);

    const value = yuga.duration(5000);

    expect(value.constructor.name).toBe("Duration");
    expect(inspect(value)).toMatch(/^Duration \{/);
    expect(Object.prototype.toString.call(value)).toBe("[object Object]");
  });

  it("should keep the names of the instance's methods", () => {
    expect(methods.toSorted()).toEqual(
      `constructor $v $T q w $isYugaClass clone get set add subtract startOf endOf
        isBefore isSameOrBefore isSame isSameOrAfter isAfter isValid
        diff format locale tz utc local isUTC offsetName
        daysInMonth utcOffset unix toDate toTemporal toInstant
        toPlainDate toJSON toISOString toString toUTCString valueOf
        y M D d h m s ms
        millisecond second minute hour day week date month quarter year`
        .split(/\s+/)
        .toSorted()
    );
  });

  it("should keep the names of the statics and the fields", () => {
    expect(statics.filter((name) => !["length", "name"].includes(name)).toSorted()).toEqual(
      [
        "$",
        "isYuga",
        "extend",
        "plug",
        "unix",
        "tz",
        "utc",
        "locale",
        "Ls",
        "locales",
        "en",
      ].toSorted()
    );
    expect(Object.keys(yuga.en)).toEqual(["name", "weekdays", "months", "ordinal"]);
    expect(Object.keys(yuga.tz)).toEqual(["guess", "setDefault"]);
    expect(Object.keys(instance)).toEqual(["$e", "$z", "$l", "$d", "$c"]);
    expect([
      instance.y,
      instance.M,
      instance.D,
      instance.d,
      instance.h,
      instance.m,
      instance.s,
      instance.ms,
    ]).toEqual([2024, 4, 15, 3, 10, 20, 30, 40]);
  });

  it("should keep the names of the duration's methods", () => {
    yuga.plug(duration);

    const value = yuga.duration(5000);

    expect(Object.getOwnPropertyNames(Object.getPrototypeOf(value)).toSorted()).toEqual(
      `constructor assign balance get as valueOf add subtract format toISOString toJSON humanize
        locale clone toTemporal toLocaleString
        years asYears months asMonths weeks asWeeks days asDays hours asHours
        minutes asMinutes seconds asSeconds milliseconds asMilliseconds`
        .split(/\s+/)
        .toSorted()
    );
  });
});

describe("Errors", () => {
  it("should throw `Invalid Date` from an invalid instance's Temporal", () => {
    const invalid = yuga("garbage");

    expect(() => invalid.toTemporal()).toThrow(new RangeError("Invalid Date"));
    expect(() => invalid.toTemporal()).toThrow(RangeError);
    expect(() => invalid.toISOString()).toThrow(RangeError);
    expect(() => invalid.toInstant()).toThrow(RangeError);
    expect(() => invalid.toPlainDate()).toThrow(RangeError);
  });

  it("should throw the platform's RangeError for an unknown time zone", () => {
    expect(() => yuga.tz("2024-05-15", "Not/AZone")).toThrow(RangeError);
    expect(() => yuga.tz("2024-05-15", "Not/AZone")).toThrow(/time zone/i);
    expect(() => yuga().tz("Not/AZone")).toThrow(RangeError);
  });

  it("should not name the minifier's variables in a stack", () => {
    const error = (() => {
      try {
        yuga("garbage").toTemporal();
      } catch (thrown) {
        return <Error>thrown;
      }
    })()!;

    expect(error.name).toBe("RangeError");
    expect(error.message).toBe("Invalid Date");
    expect(error.stack).toMatch(/^RangeError: Invalid Date\n/);
  });
});
