import { describe, expect, it } from "vitest";
import { run } from "./helpers.js";

// NOTE: Every instance has the one hidden class (V8's map), however it was made (the perf change "one
// function per unit accessor, one hidden class for every instance"). Code that reads instances of
// several maps is polymorphic, V8 stops inlining its property loads. `%HaveSameMap` (V8's natives, so
// `--allow-natives-syntax`) compares two objects' maps, which the minifier's property names don't
// change: `$e`, `$z`, `$l`, `$k`, `$h` and `$c` are set in the constructor, always in that order.

const makers = {
  now: "yuga()",
  string: 'yuga("2024-05-15T10:20:30")',
  date: "yuga(new Date(0))",
  number: "yuga(1715767200000)",
  yuga: "yuga(base)",
  unix: "yuga.unix(1715767200)",
  utc: 'yuga.utc("2024-05-15T10:20:30")',
  tz: 'yuga.tz("2024-05-15 10:20", "Asia/Tokyo")',
  options: 'yuga("2024-05-15", { locale: "de", utc: true })',
  clone: "base.clone()",
  add: 'base.add(1, "day")',
  addMonth: 'base.add(1, "month")',
  subtract: 'base.subtract(1, "year")',
  set: 'base.set("hour", 3)',
  startOf: 'base.startOf("month")',
  endOf: 'base.endOf("week")',
  locale: 'base.locale("fr")',
  localeWithCalendar: 'base.locale("he-u-ca-hebrew")',
  optionsWithCalendar: 'yuga("2024-05-15", { locale: "he-u-ca-hebrew" })',
  utcOf: "base.utc()",
  tzOf: 'base.tz("Asia/Tokyo")',
  local: "base.utc().local()",
  invalid: 'yuga("garbage")',
  invalidNull: "yuga(null)",
  invalidAdd: 'yuga("garbage").add(1, "day")',
  invalidSet: 'yuga("garbage").set("hour", 3)',
};

describe("One hidden class", () => {
  const result = <{ control: boolean; different: string[]; read: string[]; names: string[] }>run(
    `
      import { yuga as core } from "yugajs";
      import { bounds } from "yugajs/addons/bounds";
      import { format } from "yugajs/addons/format";
      import { setters } from "yugajs/addons/setters";

      // NOTE: A factory has its own class, so they all come from the one with the addon the makers use.
      const yuga = core.with(bounds, format, setters);
      const base = yuga("2024-05-15T10:20:30");
      const makers = {${Object.entries(makers)
        .map(([name, code]) => `\n        ${name}: () => ${code},`)
        .join("")}
      };
      const instances = Object.fromEntries(Object.entries(makers).map(([name, make]) => [name, make()]));
      const reference = instances.now;
      const different = () => Object.entries(instances).filter(([, value]) => !%HaveSameMap(reference, value)).map(([name]) => name);
      const fresh = different();

      // NOTE: Reading every instance builds its lazy parts (the unit fields, \`$T\`, the week and the
      // quarter), which must not change the map either.
      for (const instance of Object.values(instances)) {
        instance.year(); instance.format(); instance.quarter(); instance.$T; instance.valueOf();
      }

      console.log(JSON.stringify({
        // NOTE: The control, \`%HaveSameMap\` tells maps apart.
        control: !%HaveSameMap(reference, {}) && !%HaveSameMap(reference, Object.assign(yuga(), { extra: 1 })),
        different: fresh,
        read: different(),
        names: Object.keys(instances),
      }));
    `,
    ["--allow-natives-syntax"]
  );

  it("should tell different maps apart", () => {
    expect(result.control).toBe(true);
  });

  it("should compare every way of making an instance", () => {
    expect(result.names).toEqual(Object.keys(makers));
  });

  it("should give instances made in different ways the same map", () => {
    expect(result.different).toEqual([]);
  });

  it("should keep it after reading their lazy parts", () => {
    expect(result.read).toEqual([]);
  });
});

// NOTE: The fields cache (`$c`) holds small integers, an invalid instance's is all `NaN`. When a
// getter has read caches of two elements kinds, V8 moves the ones it reads next to the more general
// kind in place. If invalid caches were arrays of doubles (as on main), every valid cache would end up
// one, and every `%` on a field would be a call into C (`week()` 14 ns instead of 5). Invalid caches
// are plain ("tagged") values instead: valid caches a getter reads alongside them move to tagged
// too, which still hold small integers and cost little (`week()` 5.8 ns, `hour()` and `quarter()`
// 4.0 ns, the same as small integers). Frozen invalid caches would leave them small integers, but
// make every getter's read polymorphic (`week()` 12 ns, `hour()` 6.2 ns), so they aren't used.
// `$c` is read directly: the minifier keeps the `$`-prefixed names (see the note at the top).
describe("Fields cache elements", () => {
  const result = <Record<"existing" | "fresh" | "invalid", string[]>>run(
    `
      import { Session } from "node:inspector";
      import { yuga } from "yugajs";

      // NOTE: The fields cache is a private field of \`$h\`, read by the inspector, whose answers in
      // its own process are immediate.
      const session = new Session();
      session.connect();
      const post = (method, params) => {
        let answer;
        session.post(method, params, (error, result) => {
          if (error) throw error;
          answer = result;
        });
        return answer;
      };
      const fieldsOf = (instance) => {
        globalThis.cache = instance.$h;
        const { result } = post("Runtime.evaluate", { expression: "cache" });
        const { privateProperties } = post("Runtime.getProperties", { objectId: result.objectId });
        const { value } = privateProperties.find((property) => property.value?.subtype === "array");
        post("Runtime.callFunctionOn", {
          objectId: value.objectId,
          functionDeclaration: "function () { globalThis.fields = this; }",
        });
        return globalThis.fields;
      };

      const kind = (instance) => {
        // NOTE: \`year()\` fills the lazy cache.
        instance.year();
        const fields = fieldsOf(instance);

        if (%HasSmiElements(fields)) return "smi";

        return %HasDoubleElements(fields) ? "double" : "tagged";
      };
      const valid = () => [yuga("2024-05-15T10:20:30"), yuga.tz("2024-05-15 10:20", "Asia/Tokyo"), yuga.utc("2024-05-15T10:20:30")];
      const existing = valid();
      const invalid = [yuga(null), yuga("garbage"), yuga.tz("garbage", "Asia/Tokyo"), yuga.utc("garbage")];

      // NOTE: Valid ones before and after invalid ones, through the same getters, a few times (V8
      // records what a function reads after its first few calls).
      for (let round = 0; round < 20; round++) {
        for (const instance of [...existing, ...invalid, ...existing]) {
          instance.date(); instance.hour(); instance.quarter(); instance.utcOffset();
        }
      }

      console.log(JSON.stringify({ existing: existing.map(kind), fresh: valid().map(kind), invalid: invalid.map(kind) }));
    `,
    ["--allow-natives-syntax"]
  );

  it("should give invalid instances a cache of plain values, not of doubles", () => {
    expect(result.invalid, "invalid caches").toEqual(Array(4).fill("tagged"));
  });

  it("should keep the caches of new valid instances small integers", () => {
    expect(result.fresh, "new valid caches").toEqual(Array(3).fill("smi"));
  });

  it("should move valid caches read alongside invalid ones to plain values, not to doubles", () => {
    expect(result.existing, "valid caches read alongside invalid ones").toEqual(
      Array(3).fill("tagged")
    );
  });
});
