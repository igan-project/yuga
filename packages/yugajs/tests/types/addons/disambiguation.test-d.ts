import { yuga as core, type yuga } from "yugajs";
import { disambiguation, type Disambiguation } from "yugajs/addons/disambiguation";
import { inputs } from "yugajs/addons/inputs";
import { periods } from "yugajs/addons/periods";
import { expectTypeOf, test } from "vitest";

const f = core.with(disambiguation, inputs);
const zone = "America/New_York";

test("the options of a factory with the addon have `disambiguation`", () => {
  expectTypeOf(
    f("2026-11-01 01:30", { zone, disambiguation: "reject" })
  ).toExtend<yuga.Yuga.Unchecked>();
  expectTypeOf(f.tz("2026-11-01 01:30", zone)).toExtend<yuga.Yuga.Unchecked>();

  // @ts-expect-error not one of Temporal's choices
  f("2026-11-01 01:30", { disambiguation: "last" });
  // @ts-expect-error core has no such option
  core("2026-11-01 01:30", { disambiguation: "later" });
});

test("only `reject` can give an invalid date for a value that is valid", () => {
  const plain = Temporal.PlainDateTime.from("2026-11-01T01:30");
  const mode: Disambiguation = "reject" as Disambiguation;

  expectTypeOf(f(plain, { zone, disambiguation: "later" }).year).toEqualTypeOf<number>();
  expectTypeOf(f(plain, { zone }).year).toEqualTypeOf<number>();
  // @ts-expect-error may be invalid
  String(f(plain, { zone, disambiguation: "reject" }).year);
  // @ts-expect-error may be invalid
  String(f(plain, { zone, disambiguation: mode }).year);
});

test("the reasons of a rejected time", () => {
  const date = f("2026-11-01 01:30", { zone, disambiguation: "reject" });

  if (!date.isValid()) {
    expectTypeOf<"skipped-time" | "repeated-time">().toExtend<typeof date.reason>();
  }
});

test("the booking form of the README", () => {
  const typed: string = "2026-11-01 01:30";
  const found = (["earlier", "later"] as const)
    .map((choice) => f(typed, { zone, disambiguation: choice }))
    .filter((date) => date.isValid());

  expectTypeOf(found.map((date) => date.year)).toEqualTypeOf<number[]>();
});

test("periods refuses too", () => {
  const plain = Temporal.PlainDateTime.from("2026-11-01T01:30");
  const all = core.with(disambiguation, inputs, periods);

  expectTypeOf(
    all.periods(plain, {}, { zone, disambiguation: "later" }).year
  ).toEqualTypeOf<number>();
  // @ts-expect-error may be invalid
  String(all.periods(plain, {}, { zone, disambiguation: "reject" }).year);
});
