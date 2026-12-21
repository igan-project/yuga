import { test } from "vitest";
import { defineAddon, yuga, type Addon } from "yugajs";

type AddonConfig = { suffix: string };

const configured = defineAddon<AddonConfig>((config, Yuga) => {
  const suffix: string = config.suffix;
  const proto: yuga.Yuga = Yuga.prototype;

  void suffix;
  void proto;
});
const plain = defineAddon<undefined>((_, Yuga) => {
  const proto: yuga.Yuga = Yuga.prototype;

  void proto;
});
const optional = defineAddon<AddonConfig | undefined>((config, Yuga) => {
  const suffix: string | undefined = config?.suffix;
  const proto: yuga.Yuga = Yuga.prototype;

  void suffix;
  void proto;
});
// NOTE: An addon is given the class, then the factory: it needs no import of `yugajs`.
const targets = defineAddon<undefined>((_, yugaClass, factory) => {
  const created: yuga.Yuga = yugaClass.create(0, undefined);
  const zoned: yuga.Yuga = yugaClass.create(0, "UTC", "en", "iso8601", null);
  const built: yuga.Yuga = new yugaClass({ parsable: 0 });
  const proto: yuga.Yuga = yugaClass.prototype;
  const same: yuga.Factory = factory;
  const now: yuga.Yuga = factory();

  // @ts-expect-error the class's internal constructor (an epoch and a zone) isn't part of its type
  void new yugaClass(0, "UTC");
  // @ts-expect-error the time zone is required, `undefined` is the system's
  yugaClass.create(0);

  void [created, zoned, built, proto, same, now];
});
const typed: Addon<AddonConfig> = configured;
const typedByNamespace: yuga.Addon<AddonConfig> = configured;
const dependent = defineAddon<undefined>(() => {}, [plain, configured]);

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

test("addons/index types", () => {});
