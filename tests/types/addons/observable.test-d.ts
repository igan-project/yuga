import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { observable } from "yugajs/addons/observable";

yuga.with(observable);

test("importing observable alone doesn't type the recurrence plugin", () => {
  // @ts-expect-error `recurrence` is the recurrence addon's, observable doesn't import it.
  yuga.recurrence("FREQ=DAILY");
});

/**
 * The shapes TC39-style libraries (RxJS's `from` and other libraries) look for.
 */
interface Subscribable {
  subscribe(observer: { next?(value: yuga.Yuga): void }): {
    unsubscribe(): void;
  };
}

test("addons/observable types", () => {
  const day = yuga();
  const subscription = day.subscribe((next, previous) => {
    expectTypeOf(next).toEqualTypeOf<yuga.Yuga>();
    expectTypeOf(previous).toEqualTypeOf<yuga.Yuga>();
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
});
