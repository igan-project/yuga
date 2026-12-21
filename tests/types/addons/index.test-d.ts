import { test } from "vitest";
import { yuga } from "yugajs";
import { defineExtension, definePlugin } from "yugajs/addons";

type ExtensionConfig = { suffix: string };
type PluginConfig = { prefix: string };

const extensionConfigured = defineExtension<ExtensionConfig>((config, Yuga) => {
  const suffix: string = config.suffix;
  const proto: yuga.Yuga = Yuga.prototype;

  void suffix;
  void proto;
});
const extensionPlain = defineExtension<undefined>((_, Yuga) => {
  const proto: yuga.Yuga = Yuga.prototype;

  void proto;
});
const extensionOptional = defineExtension<ExtensionConfig | undefined>((config, Yuga) => {
  const suffix: string | undefined = config?.suffix;
  const proto: yuga.Yuga = Yuga.prototype;

  void suffix;
  void proto;
});
// NOTE: An extension is given the class, then the factory: it needs no import of `yugajs`.
const extensionTargets = defineExtension<undefined>((_, yugaClass, factory) => {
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
const extensionTyped: yuga.Extension<ExtensionConfig> = extensionConfigured;

yuga.extend(extensionConfigured, { suffix: "!" });
yuga.extend(extensionPlain);
yuga.extend(extensionTargets);
yuga.extend(extensionTyped, { suffix: "?" });
yuga.extend(extensionOptional);
yuga.extend(extensionOptional, { suffix: "!" });

// @ts-expect-error the config is required
yuga.extend(extensionConfigured);
// @ts-expect-error the config has to match
yuga.extend(extensionConfigured, { suffix: 1 });
// @ts-expect-error there is no config to give
yuga.extend(extensionPlain, { suffix: "!" });
// @ts-expect-error not even `undefined`, there is no config argument
yuga.extend(extensionPlain, undefined);
// @ts-expect-error an extensionOptional config still has to match
yuga.extend(extensionOptional, { suffix: 1 });

const pluginConfigured = definePlugin<PluginConfig>((config, factory) => {
  const prefix: string = config.prefix;
  const now: yuga.Yuga = factory();

  void prefix;
  void now;
});
const pluginPlain = definePlugin<undefined>((_, factory) => {
  const now: yuga.Yuga = factory();

  void now;
});
const pluginOptional = definePlugin<PluginConfig | undefined>((config, factory) => {
  const prefix: string | undefined = config?.prefix;
  const now: yuga.Yuga = factory();

  void prefix;
  void now;
});
// NOTE: A plugin is given the factory, then the class.
const pluginTargets = definePlugin<undefined>((_, factory, yugaClass) => {
  const created: yuga.Yuga = yugaClass.create(0, undefined);
  const same: yuga.YugaClass = yugaClass;
  const now: yuga.Yuga = factory();

  void [created, same, now];
});
const pluginTyped: yuga.Plugin<PluginConfig> = pluginConfigured;

yuga.plug(pluginConfigured, { prefix: "!" });
yuga.plug(pluginPlain);
yuga.plug(pluginTargets);
yuga.plug(pluginTyped, { prefix: "?" });
// NOTE: An pluginOptional config can be left out, the same as `yuga.extend`.
yuga.plug(pluginOptional);
yuga.plug(pluginOptional, { prefix: "!" });

// NOTE: `extend` and `plug` share the type of their config argument.
export const none: yuga.ConfigArgs<undefined> = [];
export const maybe: yuga.ConfigArgs<PluginConfig | undefined>[] = [
  [],
  [undefined],
  [{ prefix: "!" }],
];
export const needed: yuga.ConfigArgs<PluginConfig> = [{ prefix: "!" }];

// @ts-expect-error the config is required
yuga.plug(pluginConfigured);
// @ts-expect-error the config has to match
yuga.plug(pluginConfigured, { prefix: 1 });
// @ts-expect-error there is no config to give
yuga.plug(pluginPlain, { prefix: "!" });
// @ts-expect-error an pluginOptional config still has to match
yuga.plug(pluginOptional, { prefix: 1 });
// @ts-expect-error a config can't be left out of the arguments
export const missing: yuga.ConfigArgs<PluginConfig> = [];

test("addons/index types", () => {});
