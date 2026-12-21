import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { augment } from "yugajs/addons/augment";
import { inputs } from "yugajs/addons/inputs";

const factory = yuga.with(augment);

// `augment` takes functions of core's class and the root factory, and the options last.
factory.augment((Class, root) => {
  expectTypeOf(Class.prototype.year).toBeFunction();
  expectTypeOf(root.unix).toBeFunction();
});
factory.augment(
  () => {},
  () => {},
  { warn: false }
);
yuga.with(inputs, augment).augment(() => {}, { warn: true });

test("addons/augment types, the arguments are checked", () => {
  // @ts-expect-error -- Nothing to augment with.
  factory.augment();
  // @ts-expect-error -- Options only.
  factory.augment({ warn: false });
  // @ts-expect-error -- An addon is not a function of `augment`, install it with `with`.
  factory.augment(inputs);
  // @ts-expect-error -- The warning is a boolean.
  factory.augment(() => {}, { warn: "no" });
});

test("addons/augment types, a factory without it doesn't", () => {
  // @ts-expect-error -- not installed.
  yuga.augment(() => {});
});
