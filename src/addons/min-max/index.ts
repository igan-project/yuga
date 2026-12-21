import { defineAddon, type yuga as yugaType, type Addon } from "yugajs";

declare module "yugajs" {
  export namespace yuga {
    export interface Factory {
      /**
       * The earliest of the instances (or parsables), the same object that was passed in for an
       * instance of the factory (the first one on ties). `null` with no input, and an invalid
       * instance as soon as one input is invalid.
       *
       * NOTE: Parsables are a yugajs addition, Day.js's `minMax` throws on non-instances.
       */
      min(...instances: yugaType.Parsable[]): yugaType.Yuga | null;
      min(instances: yugaType.Parsable[]): yugaType.Yuga | null;

      /**
       * The latest of the instances (or parsables), the same object that was passed in for an
       * instance of the factory (the first one on ties). `null` with no input, and an invalid
       * instance as soon as one input is invalid.
       */
      max(...instances: yugaType.Parsable[]): yugaType.Yuga | null;
      max(instances: yugaType.Parsable[]): yugaType.Yuga | null;

      /**
       * The middle instance by time, the same object that was passed in for an instance of the
       * factory. With an even count it's the earlier of the two middle ones (so it's always one of
       * the inputs), and the first one on ties (equal instances keep their input order, so the
       * middle one of three equal inputs is the second). `null` with no input, and an invalid
       * instance as soon as one input is invalid.
       */
      median(...instances: yugaType.Parsable[]): yugaType.Yuga | null;
      median(instances: yugaType.Parsable[]): yugaType.Yuga | null;
    }
  }
}

/**
 * The arguments as a list, spread or a single array.
 */
const listOf = (args: unknown[]) =>
  <yugaType.Parsable[]>(args.length === 1 && Array.isArray(args[0]) ? args[0] : args);

/**
 * Min / max / median of instances, Day.js's `minMax` plugin plus `median`.
 */
export const minMax: Addon<undefined> = defineAddon<undefined>((_, Class, yuga) => {
  // NOTE: An instance of another factory is copied into this one, the result belongs to it.
  const instanceOf = (item: yugaType.Parsable) =>
    item instanceof Class ? <yugaType.Yuga>item : yuga(item);

  /**
   * The earliest (`-1`) or latest (`1`) one, `null` when there are none. Like Day.js, the last
   * invalid instance wins over everything else.
   *
   * NOTE: perf, one loop that converts lazily; a strict comparison keeps the first one on ties.
   */
  const extreme = (args: unknown[], sign: 1 | -1) => {
    let result: yugaType.Yuga | null = null;
    let invalid: yugaType.Yuga | undefined;

    for (const item of listOf(args)) {
      const instance = instanceOf(item);

      // NOTE: `NaN` is the only value not equal to itself.
      if (instance.$e !== instance.$e) {
        invalid = instance;
      } else if (!result || (instance.$e - result.$e) * sign > 0) {
        result = instance;
      }
    }

    return invalid ?? result;
  };

  yuga.min = (...args: unknown[]) => extreme(args, -1);

  yuga.max = (...args: unknown[]) => extreme(args, 1);

  yuga.median = (...args: unknown[]) => {
    const instances = listOf(args).map(instanceOf);

    // NOTE: `toSorted` is stable, so equal instances keep their input order.
    return (
      instances.findLast((instance) => !instance.isValid()) ??
      instances.toSorted((a, b) => a.$e - b.$e)[(instances.length - 1) >> 1] ??
      null
    );
  };
});
