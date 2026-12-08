import { test } from "vitest";
import { yuga } from "yugajs";
import { defineExtension } from "yugajs/extension";

type Config = { suffix: string };

const configured = defineExtension<Config>((config, Yuga) => {
  const suffix: string = config.suffix;
  const proto: yuga.Yuga = Yuga.prototype;

  void suffix;
  void proto;
});
const plain = defineExtension<undefined>((_, Yuga) => {
  const proto: yuga.Yuga = Yuga.prototype;

  void proto;
});
const optional = defineExtension<Config | undefined>((config, Yuga) => {
  const suffix: string | undefined = config?.suffix;
  const proto: yuga.Yuga = Yuga.prototype;

  void suffix;
  void proto;
});
const typed: yuga.Extension<Config> = configured;

yuga.extend(configured, { suffix: "!" });
yuga.extend(plain);
yuga.extend(typed, { suffix: "?" });
yuga.extend(optional);
yuga.extend(optional, { suffix: "!" });

// @ts-expect-error the config is required
yuga.extend(configured);
// @ts-expect-error the config has to match
yuga.extend(configured, { suffix: 1 });
// @ts-expect-error there is no config to give
yuga.extend(plain, { suffix: "!" });
// @ts-expect-error not even `undefined`, there is no config argument
yuga.extend(plain, undefined);
// @ts-expect-error an optional config still has to match
yuga.extend(optional, { suffix: 1 });

test("extension/index types", () => {});
