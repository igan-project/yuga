import { yuga } from "@/index.js";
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
    const plugin = definePlugin<string>((config, factory) => {
      configs.push(config);
      expect(factory).toBe(yuga);
    });

    yuga.extend(extension, "extension");
    yuga.plug(plugin, "plugin");

    expect(configs).toEqual(["extension", "plugin"]);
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
