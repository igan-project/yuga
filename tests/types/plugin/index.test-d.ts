import { test } from "vitest";
import { yuga } from "yugajs";
import { definePlugin } from "yugajs/plugin";

type Config = { prefix: string };

const configured = definePlugin<Config>((config, factory) => {
  const prefix: string = config.prefix;
  const now: yuga.Yuga = factory();

  void prefix;
  void now;
});
const plain = definePlugin<undefined>((_, factory) => {
  const now: yuga.Yuga = factory();

  void now;
});
const optional = definePlugin<Config | undefined>((config, factory) => {
  const prefix: string | undefined = config?.prefix;
  const now: yuga.Yuga = factory();

  void prefix;
  void now;
});
// NOTE: A plugin is given the factory, then the class.
const targets = definePlugin<undefined>((_, factory, yugaClass) => {
  const created: yuga.Yuga = yugaClass.create(0, undefined);
  const same: yuga.YugaClass = yugaClass;
  const now: yuga.Yuga = factory();

  void [created, same, now];
});
const typed: yuga.Plugin<Config> = configured;

yuga.plug(configured, { prefix: "!" });
yuga.plug(plain);
yuga.plug(targets);
yuga.plug(typed, { prefix: "?" });
// NOTE: An optional config can be left out, the same as `yuga.extend`.
yuga.plug(optional);
yuga.plug(optional, { prefix: "!" });

// NOTE: `extend` and `plug` share the type of their config argument.
export const none: yuga.ConfigArgs<undefined> = [];
export const maybe: yuga.ConfigArgs<Config | undefined>[] = [[], [undefined], [{ prefix: "!" }]];
export const needed: yuga.ConfigArgs<Config> = [{ prefix: "!" }];

// @ts-expect-error the config is required
yuga.plug(configured);
// @ts-expect-error the config has to match
yuga.plug(configured, { prefix: 1 });
// @ts-expect-error there is no config to give
yuga.plug(plain, { prefix: "!" });
// @ts-expect-error an optional config still has to match
yuga.plug(optional, { prefix: 1 });
// @ts-expect-error a config can't be left out of the arguments
export const missing: yuga.ConfigArgs<Config> = [];

test("plugin/index types", () => {});
