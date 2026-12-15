import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { subscribable } from "yugajs/extension/subscribable";

yuga.extend(subscribable);

/**
 * The shapes TC39-style libraries (RxJS's `from` and other libraries) look for.
 */
interface Subscribable {
  subscribe(observer: { next?(value: yuga.Yuga): void }): { unsubscribe(): void };
}

test("extension/subscribable types", () => {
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

test("extension/subscribable is an RxJS interop observable", () => {
  const day = yuga();

  expectTypeOf(day).toExtend<InteropObservable>();
  expectTypeOf(day[Symbol.observable]()).toExtend<Subscribable>();
});
