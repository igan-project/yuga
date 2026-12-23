import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { augment } from "yugajs/addons/augment";
import { inputs } from "yugajs/addons/inputs";

const factory = yuga.with(augment);

// `augment` takes an object of functions of core's class and the root factory, and the options.
factory.augment({
  first: (Class, root) => {
    expectTypeOf(Class.prototype.year).toBeFunction();
    expectTypeOf(root.unix).toBeFunction();
  },
});
factory.augment({ "fix-1": () => {}, "fix-2": () => {} }, { quiet: true });
yuga.with(inputs, augment).augment({ "fix-3": () => {} }, { quiet: false });
yuga.with(inputs, augment).augment({ "fix-4": () => {}, "fix-5": () => {} }, { quiet: ["fix-4"] });

test("addons/augment types, the arguments are checked", () => {
  // @ts-expect-error -- Nothing to augment with.
  factory.augment();
  // @ts-expect-error -- The positional form is gone, the functions are values of an object.
  factory.augment(() => {});
  // @ts-expect-error -- An addon is not a function of `augment`, install it with `with`.
  factory.augment({ addon: inputs });
  // @ts-expect-error -- `quiet` is a boolean or a list of keys.
  factory.augment({ fix: () => {} }, { quiet: "no" });
  // @ts-expect-error -- `warn` is gone, `quiet` replaced it.
  factory.augment({ fix: () => {} }, { warn: false });
});

test("addons/augment types, a factory without it doesn't", () => {
  // @ts-expect-error -- not installed.
  yuga.augment({ fix: () => {} });
});
