import { Yuga, yuga } from "@/index.js";
import { defineExtension } from "@/extension/index.js";
import { relativeTime } from "@/extension/relative-time/index.js";
import { definePlugin } from "@/plugin/index.js";
import { describe, expect, it, vi } from "vitest";

describe("defineExtension and definePlugin", () => {
  it("return what they are given", () => {
    const extension = defineExtension<undefined>(() => {});
    const plugin = definePlugin<undefined>(() => {});

    expect(defineExtension(extension)).toBe(extension);
    expect(definePlugin(plugin)).toBe(plugin);
  });

  it("are installed with the config", () => {
    const configs: string[] = [];
    const extension = defineExtension<string>((config) => void configs.push(config));
    const plugin = definePlugin<string>((config) => void configs.push(config));

    yuga.extend(extension, "extension");
    yuga.plug(plugin, "plugin");

    expect(configs).toEqual(["extension", "plugin"]);
  });

  it("return the factory from extend and plug, so installs chain", () => {
    const configs: string[] = [];
    const first = defineExtension<string>((config) => void configs.push(config));
    const second = defineExtension<string>((config) => void configs.push(config));
    const plugin = definePlugin<string>((config) => void configs.push(config));

    expect(yuga.extend(first, "first").extend(second, "second").plug(plugin, "plugin")).toBe(yuga);
    expect(configs).toEqual(["first", "second", "plugin"]);
    // NOTE: An install that does nothing (again, or not a function) still returns the factory.
    expect(yuga.extend(first, "again")).toBe(yuga);
    expect(yuga.plug(<never>null)).toBe(yuga);
    expect(configs).toEqual(["first", "second", "plugin"]);
  });

  it("are given the class and the factory, their own target first", () => {
    const extension = vi.fn<yuga.Extension<undefined>>();
    const plugin = vi.fn<yuga.Plugin<undefined>>();

    yuga.extend(extension);
    yuga.plug(plugin);

    // NOTE: The exact references (`toBe`, not a deep equal): the class of every instance and the
    // one factory.
    expect(extension.mock.calls).toHaveLength(1);
    expect(extension.mock.calls[0]).toHaveLength(3);
    expect(extension.mock.calls[0]![0]).toBeUndefined();
    expect(extension.mock.calls[0]![1]).toBe(Yuga);
    expect(extension.mock.calls[0]![2]).toBe(yuga);

    expect(plugin.mock.calls).toHaveLength(1);
    expect(plugin.mock.calls[0]).toHaveLength(3);
    expect(plugin.mock.calls[0]![0]).toBeUndefined();
    expect(plugin.mock.calls[0]![1]).toBe(yuga);
    expect(plugin.mock.calls[0]![2]).toBe(Yuga);
  });

  it("can create instances and read the hooks from what they are given, without imports", () => {
    let created: yuga.Yuga | undefined;
    let handlers: unknown;

    yuga.extend(
      defineExtension<undefined>((_, yugaClass, factory) => {
        created = yugaClass.create(0, "UTC");
        handlers = factory.$.handlers;
      })
    );

    expect(created).toBeInstanceOf(Yuga);
    expect(created!.toISOString()).toBe("1970-01-01T00:00:00.000Z");
    expect(yuga.isYuga(created)).toBe(true);
    expect(handlers).toBe(yuga.$.handlers);

    yuga.plug(
      definePlugin<undefined>((_, factory, yugaClass) => {
        created = yugaClass.create(864e5, "UTC", factory.locale());
      })
    );

    expect(created).toBeInstanceOf(Yuga);
    expect(created!.toISOString()).toBe("1970-01-02T00:00:00.000Z");
  });

  it("are installed once, the config of a later call is ignored", () => {
    const configs: string[] = [];
    const extension = defineExtension<string>((config) => void configs.push(config));
    const plugin = definePlugin<string>((config) => void configs.push(config));

    yuga.extend(extension, "first");
    yuga.extend(extension, "second");
    yuga.plug(plugin, "first");
    yuga.plug(plugin, "second");
    yuga.plug(plugin, "third");

    // NOTE: Neither run again nor warned about, see `install`.
    expect(configs).toEqual(["first", "first"]);
  });

  it("keep the config of the first call for a built-in extension", () => {
    const rounding = vi.fn<(value: number) => number>(Math.floor);

    yuga.extend(relativeTime);
    yuga.extend(relativeTime, { rounding });

    expect(yuga("2024-05-15T10:00:00Z").from("2024-05-15T11:59:00Z")).toBe("2 hours ago");
    expect(rounding).not.toHaveBeenCalled();
  });
});
