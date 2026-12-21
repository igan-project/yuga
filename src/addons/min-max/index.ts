import { defineAddon, type yuga as yugaType, type Addon } from "yugajs";

declare module "yugajs" {
  export namespace yuga {
    export interface AddonKinds<Ids extends string> {
      minMax: {
        Factory: {
          /**
           * The earliest of the instances (or parsables), the same object that was passed in for an
           * instance of the factory (the first one on ties). `null` with no input, and an invalid
           * instance as soon as one input is invalid.
           *
           * NOTE: Parsables are a yugajs addition, Day.js's `minMax` throws on non-instances.
           */
          min(...instances: yugaType.Parsable<Ids>[]): yugaType.Yuga<Ids> | null;
          min(instances: yugaType.Parsable<Ids>[]): yugaType.Yuga<Ids> | null;

          /**
           * The latest of the instances (or parsables), the same object that was passed in for an
           * instance of the factory (the first one on ties). `null` with no input, and an invalid
           * instance as soon as one input is invalid.
           */
          max(...instances: yugaType.Parsable<Ids>[]): yugaType.Yuga<Ids> | null;
          max(instances: yugaType.Parsable<Ids>[]): yugaType.Yuga<Ids> | null;

          /**
           * The middle instance by time, the same object that was passed in for an instance of the
           * factory. With an even count it's the earlier of the two middle ones (so it's always one
           * of the inputs), and the first one on ties (equal instances keep their input order, so
           * the middle one of three equal inputs is the second). `null` with no input, and an
           * invalid instance as soon as one input is invalid.
           */
          median(...instances: yugaType.Parsable<Ids>[]): yugaType.Yuga<Ids> | null;
          median(instances: yugaType.Parsable<Ids>[]): yugaType.Yuga<Ids> | null;
        };
      };
    }
  }
}

type Args = (yugaType.Parsable<"minMax"> | yugaType.Parsable<"minMax">[])[];

/**
 * The arguments as a list, spread or a single array.
 */
const listOf = (args: Args) => {
  try {
    return <yugaType.Parsable<"minMax">[]>(
      (args.length === 1 && Array.isArray(args[0]) ? args[0] : args)
    );
  } catch {
    // NOTE: A single value that can't be read (a revoked proxy) is one invalid input.
    return <yugaType.Parsable<"minMax">[]>args;
  }
};

/**
 * Min / max / median of instances, Day.js's `minMax` plugin plus `median`.
 */
export const minMax: Addon<undefined, "minMax"> = defineAddon<undefined, "minMax">(
  (_, Class, yuga) => {
    // NOTE: An instance of another factory is copied into this one, the result belongs to it.
    const instanceOf = (item: yugaType.Parsable<"minMax">) => {
      try {
        if (item instanceof Class) return <yugaType.Yuga<"minMax">>item;
      } catch {
        // NOTE: An item that can't be read (a revoked proxy) is invalid, `yuga` says so.
      }

      return yuga(item);
    };

    /**
     * The earliest (`-1`) or latest (`1`) one, `null` when there are none. Like Day.js, the last
     * invalid instance wins over everything else.
     *
     * NOTE: perf, one loop that converts lazily; a strict comparison keeps the first one on ties.
     */
    const extreme = (args: Args, sign: 1 | -1) => {
      let result: yugaType.Yuga<"minMax"> | null = null;
      let invalid: yugaType.Yuga<"minMax"> | undefined;

      try {
        for (const item of listOf(args)) {
          const instance = instanceOf(item);

          // NOTE: `NaN` is the only value not equal to itself.
          if (instance.$e !== instance.$e) {
            invalid = instance;
          } else if (!result || (instance.$e - result.$e) * sign > 0) {
            result = instance;
          }
        }
      } catch {
        // NOTE: A list that can't be read (an array proxy whose trap throws) is one invalid input.
        return yuga(NaN);
      }

      return invalid ?? result;
    };

    yuga.min = (...args: Args) => extreme(args, -1);

    yuga.max = (...args: Args) => extreme(args, 1);

    yuga.median = (...args: Args) => {
      let instances: yugaType.Yuga<"minMax">[];

      try {
        instances = listOf(args).map(instanceOf);
      } catch {
        return yuga(NaN);
      }

      // NOTE: `toSorted` is stable, so equal instances keep their input order.
      return (
        instances.findLast((instance) => !instance.isValid()) ??
        instances.toSorted((a, b) => a.$e - b.$e)[(instances.length - 1) >> 1] ??
        null
      );
    };
  }
);
