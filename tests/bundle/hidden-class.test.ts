import { describe, expect, it } from "vitest";
import { run } from "./helpers.js";

// NOTE: Every instance has the one hidden class (V8's map), however it was made (the perf change "one
// function per unit accessor, one hidden class for every instance"). Code that reads instances of
// several maps is polymorphic, V8 stops inlining its property loads. `%HaveSameMap` (V8's natives, so
// `--allow-natives-syntax`) compares two objects' maps, which the minifier's property names don't
// change: `$e`, `$z`, `$l`, `$d` and `$c` are set in the constructor, always in that order.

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
      import { yuga } from "yugajs";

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
        instance.year(); instance.format(); instance.week(); instance.quarter(); instance.$T; instance.valueOf();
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

// NOTE: The fields cache (`$c`) holds small integers. An invalid instance's is all `NaN`: if it were
// an array of doubles, a getter that has read it would turn the caches it reads next into doubles
// too, and every `%` on a field would become a call into C. `%HasDoubleElements` tells them apart.
describe("Fields cache elements", () => {
  const result = <Record<"existing" | "fresh" | "invalid", string[]>>run(
    `
      import { yuga } from "yugajs";

      const kind = (instance) => (instance.year(), %HasSmiElements(instance.$c) ? "smi" : %HasDoubleElements(instance.$c) ? "double" : "tagged");
      const valid = () => [yuga("2024-05-15T10:20:30"), yuga.tz("2024-05-15 10:20", "Asia/Tokyo"), yuga.utc("2024-05-15T10:20:30")];
      const existing = valid();
      const invalid = [yuga(null), yuga("garbage"), yuga.tz("garbage", "Asia/Tokyo"), yuga.utc("garbage")];

      // NOTE: Valid ones before and after invalid ones, through the same getters, a few times (V8
      // records what a function reads after its first few calls).
      for (let round = 0; round < 20; round++) {
        for (const instance of [...existing, ...invalid, ...existing]) {
          instance.date(); instance.week(); instance.hour(); instance.quarter(); instance.utcOffset();
        }
      }

      console.log(JSON.stringify({ existing: existing.map(kind), fresh: valid().map(kind), invalid: invalid.map(kind) }));
    `,
    ["--allow-natives-syntax"]
  );

  it("should give invalid instances a cache that isn't an array of doubles", () => {
    expect(result.invalid).not.toContain("double");
  });

  it("should keep valid caches out of doubles after reading invalid ones", () => {
    expect([...result.existing, ...result.fresh]).not.toContain("double");
  });
});
