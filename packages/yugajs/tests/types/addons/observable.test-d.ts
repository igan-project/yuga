import { expectTypeOf, test } from "vitest";
import { yuga as base, type yuga as yugaType } from "yugajs";
import { inputs } from "yugajs/addons/inputs";
import { observable } from "yugajs/addons/observable";
import { recurrence } from "yugajs/addons/recurrence";

const yuga = base.with(observable);

test("importing observable alone doesn't type the recurrence plugin", () => {
  // @ts-expect-error `recurrence` is the recurrence addon's, observable doesn't import it.
  yuga.recurrence("FREQ=DAILY");
});

/**
 * The shapes TC39-style libraries (RxJS's `from` and other libraries) look for.
 */
interface Subscribable {
  subscribe(observer: { next?(value: yugaType.Yuga<"observable" | "bounds">): void }): {
    unsubscribe(): void;
  };
}

test("addons/observable types", () => {
  const day = yuga();
  const subscription = day.subscribe((next, previous) => {
    expectTypeOf(next).toEqualTypeOf<yugaType.Yuga<"observable" | "bounds">>();
    expectTypeOf(previous).toEqualTypeOf<yugaType.Yuga<"observable" | "bounds">>();
  });

  expectTypeOf(subscription).toBeCallableWith();
  expectTypeOf(subscription.unsubscribe).toEqualTypeOf<() => void>();
  expectTypeOf(day).toExtend<Subscribable>();
  expectTypeOf(day["@@observable"]()).toExtend<Subscribable>();
});

/**
 * A copy of RxJS's `InteropObservable`, which `from(day)` takes.
 */
interface InteropObservable {
  [Symbol.observable]: () => Subscribable;
}

test("addons/observable is an RxJS interop observable", () => {
  const day = yuga();

  expectTypeOf(day).toExtend<InteropObservable>();
  expectTypeOf(day[Symbol.observable]()).toExtend<Subscribable>();
  expectTypeOf(day["@@observable"]).toBeFunction();
  expectTypeOf(yuga.every("second")["@@observable"]).toBeFunction();
});

test("addons/observable types, a factory without the addon has none of its members", () => {
  // @ts-expect-error -- not installed.
  base().subscribe(() => {});
  // @ts-expect-error -- not installed.
  base.every("second");
  // @ts-expect-error -- not installed.
  base()["@@observable"]();
  expectTypeOf(yuga.every).toBeFunction();
});

test("addons/observable types, the clock emits the factory's instances", () => {
  const f = base.with(observable, inputs);
  const clock = f.every("minute", { zone: "UTC", immediate: true, signal: AbortSignal.abort() });

  expectTypeOf(clock.current).toEqualTypeOf<
    yugaType.Yuga<"observable" | "bounds" | "inputs" | "setters">
  >();
  expectTypeOf(clock.once()).toEqualTypeOf<
    Promise<yugaType.Yuga<"observable" | "bounds" | "inputs" | "setters"> | null>
  >();
  clock.subscribe((now) => {
    expectTypeOf(now).toEqualTypeOf<
      yugaType.Yuga<"observable" | "bounds" | "inputs" | "setters">
    >();
    now.add({ days: 1 });
  });
  // @ts-expect-error -- only the units of a boundary.
  f.every("millisecond");
});

test("addons/observable types, subscribe keeps the factory through a chain", () => {
  const f = base.with(inputs, observable);

  f.utc()
    .startOf("day")
    .add({ days: 1 })
    .subscribe(
      (next, previous) => {
        expectTypeOf(next).toEqualTypeOf<
          yugaType.Yuga<"observable" | "bounds" | "inputs" | "setters">
        >();
        expectTypeOf(previous).toEqualTypeOf<
          yugaType.Yuga<"observable" | "bounds" | "inputs" | "setters">
        >();
        next.set({ hour: 1 });
      },
      { deep: true }
    );
  expectTypeOf(f().subscribe({ next: () => {} })).toBeCallableWith();
});

test("addons/observable types, a rule has `observe` only with both addons, in either order", () => {
  const both = base.with(recurrence, observable);
  const other = base.with(observable, recurrence);
  const rule = both.recurrence({ frequency: "daily" }).or(null)!;
  const source = rule.observe({ signal: AbortSignal.abort() });

  expectTypeOf(source.current).toEqualTypeOf<yugaType.Yuga<
    | "recurrence"
    | "observable"
    | "bounds"
    | "zoneNames"
    | "format"
    | "locales"
    | "setters"
    | "plain"
  > | null>();
  expectTypeOf(source.once()).toEqualTypeOf<
    Promise<yugaType.Yuga<
      | "recurrence"
      | "observable"
      | "bounds"
      | "zoneNames"
      | "format"
      | "locales"
      | "setters"
      | "plain"
    > | null>
  >();
  expectTypeOf(other.recurrence({ frequency: "daily" }).or(null)!.observe).toBeFunction();
  // A rule made from one still has it.
  expectTypeOf(rule.with({ count: 1 }).or(null)!.tz("UTC").observe).toBeFunction();
  // @ts-expect-error -- the recurrence addon alone: no `observe`.
  base.with(recurrence).recurrence({ frequency: "daily" }).or(null)!.observe();
  // @ts-expect-error -- the observable addon alone: no rules.
  void base.with(observable).recurrence;
});

test("addons/observable types, a zone from a `string` variable may be unknown", () => {
  const zone: string = "Europe/Paris";

  expectTypeOf(yuga.every("minute", { zone }).current).toEqualTypeOf<
    yugaType.Yuga<"observable" | "bounds"> | yugaType.Yuga.Invalid
  >();
  expectTypeOf(yuga.every("minute", { zone: "UTC" }).current).toEqualTypeOf<
    yugaType.Yuga<"observable" | "bounds">
  >();
});
