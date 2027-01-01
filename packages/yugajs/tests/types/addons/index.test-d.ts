import { expectTypeOf, test } from "vitest";
import { defineAddon, yuga, type Addon } from "yugajs";

type AddonConfig = { suffix: string };

const configured = defineAddon<AddonConfig>({
  id: "configured",
  install({ config, Class: Yuga }) {
    const suffix: string = config.suffix;
    const proto: yuga.Yuga = Yuga.prototype;

    void suffix;
    void proto;
  },
});
const plain = defineAddon<undefined>({
  id: "plain",
  install({ Class: Yuga }) {
    const proto: yuga.Yuga = Yuga.prototype;

    void proto;
  },
});
const optional = defineAddon<AddonConfig | undefined>({
  id: "optional",
  install({ config, Class: Yuga }) {
    const suffix: string | undefined = config?.suffix;
    const proto: yuga.Yuga = Yuga.prototype;

    void suffix;
    void proto;
  },
});
// NOTE: An addon is given the class, then the factory: it needs no import of `yugajs`.
const targets = defineAddon<undefined>({
  id: "targets",
  install({ Class: yugaClass, yuga: factory }) {
    const created: yuga.Yuga = yugaClass.create(0, undefined);
    const zoned: yuga.Yuga = yugaClass.create(0, "UTC", "en", "iso8601");
    const built: yuga.Yuga = new yugaClass({ parsable: 0 });
    const proto: yuga.Yuga = yugaClass.prototype;
    const same: yuga.Factory = factory;
    const now: yuga.Yuga = factory();

    // @ts-expect-error the class's internal constructor (an epoch and a zone) isn't part of its type
    void new yugaClass(0, "UTC");
    // @ts-expect-error the time zone is required, `undefined` is the system's
    yugaClass.create(0);

    void [created, zoned, built, proto, same, now];
  },
});
const typed: Addon<AddonConfig> = configured;
const typedByNamespace: yuga.Addon<AddonConfig> = configured;
const dependent = defineAddon<undefined>({
  id: "dependent",
  requires: [plain, configured],
  install() {},
});

// NOTE: `with` returns a factory, and takes any number of addons without a config.
export const child: yuga.Factory = yuga.with([configured, { suffix: "!" }]);
yuga.with(plain);
yuga.with(targets);
yuga.with([typed, { suffix: "?" }]);
yuga.with([typedByNamespace, { suffix: "?" }]);
yuga.with(optional);
yuga.with([optional, { suffix: "!" }]);
yuga.with(plain, optional, targets, dependent);
yuga
  .with(plain)
  .with(optional)
  .with([configured, { suffix: "!" }]);

// NOTE: Tuples and bare addons mix, the config of each is checked against its own addon.
export const mixed: yuga.Factory = yuga.with(
  plain,
  [configured, { suffix: "!" }],
  optional,
  [optional, { suffix: "?" }],
  targets
);

// @ts-expect-error the old form, a bare object is not an entry
yuga.with(configured, { suffix: "!" });
// @ts-expect-error the old form of an optional config
yuga.with(optional, { suffix: "!" });
// @ts-expect-error a tuple has the config of its own addon, not the next one's
yuga.with([configured, { suffix: "!" }], [optional, { suffix: 1 }]);
// @ts-expect-error a tuple has its config
yuga.with([configured]);
// @ts-expect-error a bare object among tuples
yuga.with([configured, { suffix: "!" }], { suffix: "!" });
// @ts-expect-error the config is required
yuga.with(configured);
// @ts-expect-error the config has to match
yuga.with([configured, { suffix: 1 }]);
// @ts-expect-error there is no config to give
yuga.with([plain, { suffix: "!" }]);
// @ts-expect-error not even `undefined`, there is no config to give
yuga.with([plain, undefined]);
// @ts-expect-error an optional config still has to match
yuga.with([optional, { suffix: 1 }]);
// @ts-expect-error a function that isn't an addon (from `defineAddon`) can't be installed
yuga.with(() => {});
// @ts-expect-error several addons take no configs
yuga.with(plain, configured);

// NOTE: The type of an entry of `with`: an addon with no config, or a tuple with the config.
export const none: yuga.WithEntry<undefined>[] = [plain];
export const maybe: yuga.WithEntry<AddonConfig | undefined>[] = [
  optional,
  [optional, { suffix: "!" }],
];
export const needed: yuga.WithEntry<AddonConfig> = [configured, { suffix: "!" }];

// @ts-expect-error a config can't be left out of the tuple
export const missing: yuga.WithEntry<AddonConfig> = [configured];

// NOTE: Any number of entries gives the exact type, no overload caps it.
const id = <Id extends string>() =>
  defineAddon<undefined, Id>({
    id: "id",
    install() {},
  });
const withConfig = <Id extends string>() =>
  defineAddon<AddonConfig, Id>({
    id: "withConfig",
    install() {},
  });
const a1 = id<"a1">();
const a2 = id<"a2">();
const a3 = withConfig<"a3">();
const a4 = id<"a4">();
const a5 = id<"a5">();
const a6 = withConfig<"a6">();
const a7 = id<"a7">();
const a8 = id<"a8">();
const a9 = id<"a9">();
const a10 = id<"a10">();
const a11 = withConfig<"a11">();
const a12 = id<"a12">();
const a13 = id<"a13">();
const a14 = defineAddon<AddonConfig | undefined, "a14">({
  id: "a14",
  install() {},
});

const many = yuga.with(
  a1,
  a2,
  [a3, { suffix: "!" }],
  a4,
  a5,
  [a6, { suffix: "?" }],
  a7,
  a8,
  [a1],
  a9,
  a10,
  [a11, { suffix: "." }],
  a12,
  a13,
  [a14, { suffix: "," }]
);
type ManyIds =
  | "a1"
  | "a2"
  | "a3"
  | "a4"
  | "a5"
  | "a6"
  | "a7"
  | "a8"
  | "a9"
  | "a10"
  | "a11"
  | "a12"
  | "a13"
  | "a14";

// An entry with a config is checked against its addon, among many others, and the chain adds on.
const chained = yuga
  .with(a1, [a3, { suffix: "!" }])
  .with(a2, a4, a5, a7, a8, a9, a10, a12, a13, a14);

// A list of addons spread in is one entry per item.
const list = [a1, a2, a4];
const spread = yuga.with(...list);

test("addons/index types", () => {
  expectTypeOf(many).toEqualTypeOf<yuga.Factory<ManyIds>>();
  expectTypeOf(chained).toEqualTypeOf<
    yuga.Factory<
      "a1" | "a2" | "a3" | "a4" | "a5" | "a7" | "a8" | "a9" | "a10" | "a12" | "a13" | "a14"
    >
  >();
  expectTypeOf(yuga.with()).toEqualTypeOf<yuga.Factory>();
  expectTypeOf(yuga.with(a1).with()).toEqualTypeOf<yuga.Factory<"a1">>();
  expectTypeOf(yuga.with([a3, { suffix: "!" }], a1)).toEqualTypeOf<yuga.Factory<"a1" | "a3">>();
  expectTypeOf(spread).toEqualTypeOf<yuga.Factory<"a1" | "a2" | "a4">>();
  // A callback in a config is typed by its addon.
  yuga.with(a1, a2, a4, a5, a7, a8, a9, a10, a12, a13, [
    defineAddon<{ fn(n: number): number }, "cb">({
      id: "cb",
      install() {},
    }),
    { fn: (n) => n + 1 },
  ]);
});

// @ts-expect-error a wrong config among many entries
yuga.with(a1, a2, [a3, { suffix: "!" }], a4, a5, [a6, { suffix: 1 }], a7, a8, a9, a10, a12, a13);
// @ts-expect-error a config left out among many entries
yuga.with(a1, a2, a3, a4, a5, a7, a8, a9, a10, a12, a13);
// @ts-expect-error a bare object among many entries
yuga.with(a1, a2, a4, a5, a7, a8, a9, a10, a12, a13, { suffix: "!" });
// @ts-expect-error the old form, addon then config, at any length
yuga.with(a1, a2, a4, a5, a7, a8, a9, a10, a12, a13, a3, { suffix: "!" });
// @ts-expect-error a config for an addon that takes none, among many entries
yuga.with(a1, a2, [a4, { suffix: "!" }], a5, a7, a8, a9, a10, a12, a13);
// @ts-expect-error a chained call is checked too
yuga.with(a1).with(a2, [a3, { suffix: 1 }]);
// @ts-expect-error a key the addon's config lacks, among many entries
yuga.with(a1, a2, [a3, { suffix: "!", other: 1 }], a4, a5, a7, a8, a9, a10, a12, a13);
