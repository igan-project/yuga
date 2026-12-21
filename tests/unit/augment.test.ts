import { format } from "@/addons/format/index.js";
import { augment } from "@/addons/augment/index.js";
import { setters } from "@/addons/setters/index.js";
import { yuga as base } from "@/index.js";
import { describe, expect, it, vi } from "vitest";

describe("Augment addon", () => {
  it("should not exist on a factory without the addon", () => {
    expect("augment" in base).toBe(false);
  });

  it("should change core's class for every factory, the ones made before too", () => {
    const early = base.with(setters);
    const factory = base.with(augment);
    const calls: unknown[][] = [];

    factory.augment(
      (Class, root) => {
        calls.push([Class, root]);
        (<Record<string, unknown>>(<unknown>Class.prototype))["augmentedAnswer"] = () => 42;
      },
      { warn: false }
    );

    expect((<{ augmentedAnswer(): number }>(<unknown>early("2024-05-15"))).augmentedAnswer()).toBe(
      42
    );
    expect((<{ augmentedAnswer(): number }>(<unknown>base("2024-05-15"))).augmentedAnswer()).toBe(
      42
    );
    expect(calls[0]![1]).toBe(base);
    expect(calls.every(([, root]) => root === base)).toBe(true);
    expect(new Set(calls.map(([Class]) => Class)).size).toBe(calls.length);
  });

  it("should catch a function that throws and run the rest", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const ran = vi.fn<() => void>();

    expect(() =>
      base.with(augment).augment(
        () => {
          throw new Error("boom");
        },
        ran,
        { warn: false }
      )
    ).not.toThrow();
    expect(ran).toHaveBeenCalled();

    warn.mockRestore();
  });

  it("should skip an addon, install it with with", () => {
    const ran = vi.fn<(Class: unknown, root: unknown) => void>();

    base.with(augment).augment(<never>augment, { warn: false });
    base.with(augment).augment(<never>setters, ran, { warn: false });
    expect(ran).toHaveBeenCalled();
    expect(new Set(ran.mock.calls.map(([Class]) => Class)).size).toBe(ran.mock.calls.length);
  });

  it("should replace a method an addon added on every factory, once, the ones made later too", () => {
    const early = base.with(format);
    const other = base.with(format, setters);
    const calls: number[] = [];
    const factory = base.with(augment);

    factory.augment(
      (Class) => {
        const prototype = <Record<string, (this: unknown, ...args: unknown[]) => unknown>>(
          (<unknown>Class.prototype)
        );
        const original = prototype["format"];

        if (!original) return;
        prototype["format"] = function (...args) {
          calls.push(1);

          return `<${original.apply(this, args)}>`;
        };
      },
      { warn: false }
    );

    const later = base.with(format, setters).with(augment);

    expect(early("2024-05-15").format("YYYY")).toBe("<2024>");
    expect(other("2024-05-15").format("YYYY")).toBe("<2024>");
    expect(later("2024-05-15").format("YYYY")).toBe("<2024>");
    expect(calls).toHaveLength(3);
  });

  it("should apply a function of augment to a method of core once on a factory with addons", () => {
    const early = base.with(setters);
    let count = 0;

    base.with(augment).augment(
      (Class) => {
        const original = Class.prototype.year;

        Class.prototype.year = function (this: never, ...args: never[]) {
          count++;

          return (<(...inner: unknown[]) => unknown>original).apply(this, args);
        } as never;
      },
      { warn: false }
    );
    early("2024-05-15").year();
    base.with(setters)("2024-05-15").year();
    expect(count).toBe(2);
  });
});
