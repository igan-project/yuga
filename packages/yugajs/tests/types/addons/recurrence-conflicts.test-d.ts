import { expectTypeOf, test } from "vitest";
import { yuga as base, type yuga as yugaType } from "yugajs";
import { duration } from "yugajs/addons/duration";
import { inputs } from "yugajs/addons/inputs";
import { recurrence } from "yugajs/addons/recurrence";
import { recurrenceConflicts } from "yugajs/addons/recurrence-conflicts";

const yuga = base.with(duration, recurrence, recurrenceConflicts);

type Ids =
  | "duration"
  | "recurrence"
  | "bounds"
  | "zoneNames"
  | "format"
  | "locales"
  | "setters"
  | "plain"
  | "recurrenceConflicts";
// NOTE: A rule with a time zone, one without is of dates or date-times.
type Rule = yugaType.Recurrence<Ids, "zoned">;
type Instance = yugaType.Yuga<Ids>;

// A rule read from text, checked.
const checked = <Read>(read: Read) => <Exclude<Read, yugaType.InvalidBrand>>read;

const rule = <Rule>yuga.recurrence({ frequency: "weekly" }, "2024-01-01 09:00");

// `conflicts()` returns whether, whether it is decided, and where.
const conflicts = rule.conflicts(rule);
export const conflict: boolean = conflicts.conflict;
export const decided: boolean = conflicts.decided;
export const conflictAt: Instance | null = conflicts.at;
export const conflictMethod: "calculated" | "generated" = conflicts.method;
// @ts-expect-error only the two methods
export const otherMethod: "other" = conflicts.method;
// @ts-expect-error not a rule
rule.conflicts("2024-01-01");
// @ts-expect-error `at` can be null
export const conflictAtDate: Instance = conflicts.at;

// A list gives a list of results, and the static form the pairs, with the rules themselves.
const results: yugaType.RecurrenceConflict<Ids>[] = rule.conflicts([rule, rule]);
export const firstConflict: boolean = results[0]!.conflict;
const pairs: yugaType.RecurrencePair<Ids>[] = yuga.recurrence.conflicts([rule, rule]);
export const pairA: Rule = pairs[0]!.a;
export const pairB: Rule = pairs[0]!.b;
export const pairDecided: boolean = pairs[0]!.decided;
export const pairAt: Instance | null = pairs[0]!.at;
// @ts-expect-error a list is not a result
export const notAResult: boolean = rule.conflicts([rule]).conflict;
// @ts-expect-error not a list of rules
yuga.recurrence.conflicts("2024-01-01");
// @ts-expect-error a pair has no position
export const pairIndex: number = pairs[0]!.index;

test("addons/recurrence-conflicts types, a rule keeps its factory", () => {
  const f = base.with(recurrence, inputs, recurrenceConflicts);
  const read = f.recurrence({ frequency: "daily" }, [2024, 1, 1]);
  const dailyRule = <Exclude<typeof read, yugaType.InvalidBrand>>read;

  expectTypeOf(f.recurrence.conflicts([dailyRule, dailyRule])[0]!.a).toEqualTypeOf<
    typeof dailyRule
  >();
  expectTypeOf(dailyRule.conflicts(dailyRule).at).toEqualTypeOf<yugaType.Yuga<
    | "recurrence"
    | "inputs"
    | "bounds"
    | "zoneNames"
    | "format"
    | "locales"
    | "setters"
    | "plain"
    | "recurrenceConflicts"
  > | null>();
});

test("addons/recurrence-conflicts types, a method taking a rule accepts one of any factory", () => {
  const smaller = checked(
    base.with(recurrence, recurrenceConflicts).recurrence({ frequency: "daily", count: 2 })
  );
  const bigger = checked(
    base
      .with(recurrence, recurrenceConflicts, inputs, duration)
      .recurrence({ frequency: "weekly", count: 2 })
  );
  const own = checked(yuga.recurrence({ frequency: "weekly", count: 2 }));

  expectTypeOf(own.conflicts(smaller).conflict).toBeBoolean();
  expectTypeOf(own.conflicts(bigger).conflict).toBeBoolean();
  expectTypeOf(own.conflicts([smaller, bigger, own])).toBeArray();
  expectTypeOf(yuga.recurrence.conflicts([smaller, bigger, own])).toBeArray();
  // The result stays the calling factory's.
  expectTypeOf(smaller.conflicts(bigger).at).toEqualTypeOf<yugaType.Yuga<
    | "recurrence"
    | "bounds"
    | "zoneNames"
    | "format"
    | "locales"
    | "setters"
    | "plain"
    | "recurrenceConflicts"
  > | null>();
  // @ts-expect-error -- a string is not a rule.
  own.conflicts("FREQ=DAILY");
  // @ts-expect-error -- a list of strings is not a list of rules.
  own.conflicts(["FREQ=DAILY"]);
  // @ts-expect-error -- an interval is not a rule.
  yuga.recurrence.conflicts([yuga.duration("PT1H")]);
});

test("addons/recurrence-conflicts types, the other rules are valid ones", () => {
  const unchecked = yuga.recurrence("FREQ=DAILY");

  // @ts-expect-error -- unchecked.
  rule.conflicts(unchecked);
  // @ts-expect-error -- unchecked.
  rule.conflicts([unchecked]);
  // @ts-expect-error -- unchecked.
  yuga.recurrence.conflicts([unchecked]);
  // @ts-expect-error -- it may be invalid.
  unchecked.conflicts(rule);
  expectTypeOf(yuga.recurrence.conflicts([rule])[0]!.a).toEqualTypeOf<Rule>();
});
