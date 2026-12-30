import { conversions } from "yugajs/addons/conversions";
import { Yuga, yuga } from "yugajs";
import { duration } from "yugajs/addons/duration";
import { locales } from "yugajs/addons/locales";
import { zoneNames } from "yugajs/addons/zone-names";
import { inspect } from "node:util";
import { run } from "./helpers.js";
import { describe, expect, it } from "vitest";

// NOTE: The bundle is minified (`minify: true`), which renames every variable, function and class,
// and each name below is one an app reads: the property of an object or a class, what `inspect` and
// `String` print, the text of an error. What the minifier renames and the tests of `src` can't see:
//
// - `yuga.name` is `"G"` (a function's name is only for stack traces, nothing depends on it).
// - Classes keep their names (`keepNames` of `tsdown.config.ts`): `constructor.name` is the same in
//   the bundle as in the source, rather than a letter that changes with every build.

const instance = yuga.utc("2024-05-15T10:20:30.040");

// NOTE: Before a test installs an addon or addon, core's own.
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
    const named = yuga.with(zoneNames);
    const value = named.utc("2024-05-15T10:20:30.040");

    expect(String(yuga.utc("2024-05-15T10:20:30.040"))).toBe("2024-05-15T10:20:30.04+00:00[UTC]");
    expect(String(value)).toBe("2024-05-15T10:20:30.04+00:00[UTC]");
    expect(`${value}`).toBe(value.toString());
    expect(String(named("garbage"))).toBe("Invalid Date");
    expect(JSON.stringify({ at: value })).toBe('{"at":"2024-05-15T10:20:30.04+00:00[UTC]"}');
    expect(JSON.stringify(named("garbage"))).toBe("null");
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

  it("should keep the name of the class of a factory made by with", () => {
    const factory = yuga.with(duration);

    for (const value of [factory(), factory.with(locales)()]) {
      expect(value.constructor.name).toBe("Yuga");
      expect(inspect(value)).toMatch(/^Yuga</);
    }
  });

  it("should print the names of the classes in production", () => {
    // NOTE: A process of its own, the development hooks are read once, when a module is loaded.
    const printed = run(
      `import { inspect } from "node:util";
      import { yuga } from "yugajs";
      import { duration } from "yugajs/addons/duration";
      import { interval } from "yugajs/addons/interval";
      import { recurrence } from "yugajs/addons/recurrence";
      const factory = yuga.with(duration, interval, recurrence);
      const values = [
        yuga(),
        factory(),
        factory.with()(),
        factory.duration(5000),
        factory.interval(factory(), factory().add(1, "day")),
        factory.recurrence({ freq: "daily" }),
      ];
      console.log(JSON.stringify(values.map((value) => inspect(value, { depth: 0 }).split(" ")[0])));`,
      [],
      { NODE_ENV: "production" }
    );

    expect(printed).toEqual(["Yuga", "Yuga", "Yuga", "Duration", "Interval", "Recurrence"]);
  });

  it("should keep the name of the duration's class", () => {
    const value = yuga.with(duration).duration(5000);

    expect(value.constructor.name).toBe("Duration");
    expect(inspect(value)).toBe("Duration<PT5S>");
    expect(Object.prototype.toString.call(value)).toBe("[object Object]");
  });

  it("should keep the names of the instance's methods", () => {
    expect(methods.toSorted()).toEqual(
      `constructor $v $T $isYugaClass clone add subtract isValid or reason
        tz utc local isUTC
        year month day dayOfWeek hour minute second millisecond microsecond nanosecond
        quarter daysInMonth offset timeZoneId calendarId localeName
        toDate toTemporal equals
        valueOf toISOString toJSON toString toLocaleString`
        .split(/\s+/)
        .toSorted()
    );
  });

  it("should keep the names of the statics and the fields", () => {
    expect(statics.filter((name) => !["length", "name"].includes(name)).toSorted()).toEqual(
      ["$", "define", "isYuga", "unix", "tz", "utc", "with"].toSorted()
    );
    expect(
      Object.getOwnPropertyNames(yuga.with(locales))
        .filter((name) => !statics.includes(name))
        .toSorted()
    ).toEqual(["locale", "Ls", "locales", "en"].toSorted());
    expect(Object.keys(yuga.with(locales).en)).toEqual(["name", "weekdays", "months", "ordinal"]);
    expect(Object.keys(yuga.tz)).toEqual(["guess", "default"]);
    expect(Object.keys(instance)).toEqual(["$e", "$n", "$z", "$l", "$k", "$h", "$c"]);
    expect([
      instance.year,
      instance.month,
      instance.day,
      instance.dayOfWeek,
      instance.hour,
      instance.minute,
      instance.second,
      instance.millisecond,
    ]).toEqual([2024, 5, 15, 3, 10, 20, 30, 40]);
  });

  it("should keep the names of the duration's methods", () => {
    const value = yuga.with(duration).duration(5000);

    expect(
      Object.getOwnPropertyNames(Object.getPrototypeOf(Object.getPrototypeOf(value))).toSorted()
    ).toEqual(
      `constructor $isDurationClass get as toString valueOf add subtract format toISOString toJSON isValid reason or toLocaleString humanize
        locale localeName clone toTemporal
        microseconds nanoseconds
        years asYears months asMonths weeks asWeeks days asDays hours asHours
        minutes asMinutes seconds asSeconds milliseconds asMilliseconds`
        .split(/\s+/)
        .toSorted()
    );
  });
});

describe("Errors", () => {
  it("should give null, not throw, for an invalid instance's Temporal", () => {
    const invalid = yuga("garbage");
    const converted = yuga.with(conversions)("garbage");

    expect(invalid.toTemporal()).toBeNull();
    expect(converted.toInstant()).toBeNull();
    expect(converted.toPlainDate()).toBeNull();
    expect(yuga("garbage").toISOString()).toBe("Invalid Date");
  });

  it("should be invalid, not throw, for an unknown time zone", () => {
    expect(yuga.tz("2024-05-15", "Not/AZone").isValid()).toBe(false);
    expect(yuga().tz("Not/AZone").isValid()).toBe(false);
  });
});
