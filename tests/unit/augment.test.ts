import { augment } from "@/addons/augment/index.js";
import { format } from "@/addons/format/index.js";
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
    expect(calls).toHaveLength(1);
    expect(calls[0]![1]).toBe(base);
  });

  it("should change a method of core on factories made before and after, not one an addon installed", () => {
    const early = base.with(format, setters);
    const factory = base.with(augment);

    factory.augment(
      (Class) => {
        const prototype = <Record<string, (this: unknown) => unknown>>(<unknown>Class.prototype);

        prototype["daysInMonth"] = () => "changed";
        prototype["format"] = () => "changed";
      },
      { warn: false }
    );

    const later = base.with(format, setters);

    expect(early("2024-05-15").daysInMonth()).toBe("changed");
    expect(later("2024-05-15").daysInMonth()).toBe("changed");
    expect(early("2024-05-15").format("YYYY")).toBe("2024");
    expect(later("2024-05-15").format("YYYY")).toBe("2024");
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
    expect(ran).toHaveBeenCalledOnce();

    warn.mockRestore();
  });

  it("should skip an addon, install it with with", () => {
    const ran = vi.fn<() => void>();

    base.with(augment).augment(<never>augment, { warn: false });
    base.with(augment).augment(<never>setters, ran, { warn: false });
    expect(ran).toHaveBeenCalledOnce();
  });
});
