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
          min(...instances: yugaType.Known<Ids>[]): yugaType.Yuga<Ids> | null;
          min(...instances: yugaType.Parsable<Ids>[]): yugaType.Yuga.Unchecked<Ids> | null;
          min(instances: readonly yugaType.Known<Ids>[]): yugaType.Yuga<Ids> | null;
          min(instances: readonly yugaType.Parsable<Ids>[]): yugaType.Yuga.Unchecked<Ids> | null;

          /**
           * The latest of the instances (or parsables), the same object that was passed in for an
           * instance of the factory (the first one on ties). `null` with no input, and an invalid
           * instance as soon as one input is invalid.
           */
          max(...instances: yugaType.Known<Ids>[]): yugaType.Yuga<Ids> | null;
          max(...instances: yugaType.Parsable<Ids>[]): yugaType.Yuga.Unchecked<Ids> | null;
          max(instances: readonly yugaType.Known<Ids>[]): yugaType.Yuga<Ids> | null;
          max(instances: readonly yugaType.Parsable<Ids>[]): yugaType.Yuga.Unchecked<Ids> | null;

          /**
           * The middle instance by time, the same object that was passed in for an instance of the
           * factory. With an even count it's the earlier of the two middle ones (so it's always one
           * of the inputs), and the first one on ties (equal instances keep their input order, so
           * the middle one of three equal inputs is the second). `null` with no input, and an
           * invalid instance as soon as one input is invalid.
           */
          median(...instances: yugaType.Known<Ids>[]): yugaType.Yuga<Ids> | null;
          median(...instances: yugaType.Parsable<Ids>[]): yugaType.Yuga.Unchecked<Ids> | null;
          median(instances: readonly yugaType.Known<Ids>[]): yugaType.Yuga<Ids> | null;
          median(instances: readonly yugaType.Parsable<Ids>[]): yugaType.Yuga.Unchecked<Ids> | null;
        };
      };
    }
  }
}

type Args = (yugaType.Parsable<"minMax"> | readonly yugaType.Parsable<"minMax">[])[];

/**
 * The arguments as a list, spread or a single array.
 */
const listOf = (args: Args) => {
  return <yugaType.Parsable<"minMax">[]>(
    (args.length === 1 && Array.isArray(args[0]) ? args[0] : args)
  );
};

/**
 * Min / max / median of instances, Day.js's `minMax` plugin plus `median`.
 */
export const minMax: Addon<undefined, "minMax"> = defineAddon<undefined, "minMax">({
  id: "minMax",
  install({ Class, yuga }) {
    // NOTE: An instance of another factory is copied into this one, the result belongs to it.
    const instanceOf = (item: yugaType.Parsable<"minMax">) => {
      if (item instanceof Class) return item;

      return <yugaType.Yuga<"minMax">>yuga(item);
    };

    /**
     * The earliest (`-1`) or latest (`1`) one, `null` when there are none. Like Day.js, the last
     * invalid instance wins over everything else.
     *
     * NOTE: perf, one loop that converts lazily; a strict comparison keeps the first one on ties.
     */
    // NOTE: The least (`sign` -1), the greatest (1) or the median (0).
    const extreme = (args: Args, sign: 1 | 0 | -1) => {
      let result: yugaType.Yuga<"minMax"> | null = null;
      let invalid: yugaType.Yuga<"minMax"> | undefined;
      const sorted: yugaType.Yuga<"minMax">[] = [];
      // NOTE: The kind of the first: a plain value (`yugajs/addons/plain`) is compared by the
      // instance it keeps, and given back as it is (`items` maps that instance to it).
      let kind: string | undefined | null = null;
      const items = new Map<yugaType.Yuga<"minMax">, yugaType.Parsable<"minMax">>();

      for (const item of listOf(args)) {
        const plain = <{ $plain?: string; $u?: yugaType.Yuga<"minMax"> } | null>(<object>item);

        // NOTE: Different kinds don't compare: invalid, of the first one's.
        if (kind !== null && kind !== plain?.$plain) {
          if (!kind) return <yugaType.Yuga<"minMax">>yuga(NaN);

          const read = kind === "date" ? "plainDate" : "plainDateTime";

          return (<Record<string, (value: null) => yugaType.Yuga<"minMax">>>(<object>yuga))[read]!(
            null
          );
        }

        kind = plain?.$plain;

        const instance = plain?.$u ?? instanceOf(item);

        if (kind) items.set(instance, item);

        // NOTE: `NaN` is the only value not equal to itself.
        if (instance.$e !== instance.$e) {
          invalid = instance;
        } else if (!sign) {
          sorted.push(instance);
        } else if (
          !result ||
          (instance.$e - result.$e || (instance.$n || 0) - (result.$n || 0)) * sign > 0
        ) {
          result = instance;
        }
      }

      // NOTE: `toSorted` is stable, so equal instances keep their input order.
      const found =
        invalid ??
        (sign
          ? result
          : sorted.toSorted((a, b) => a.$e - b.$e || (a.$n || 0) - (b.$n || 0))[
              (sorted.length - 1) >> 1
            ]);

      return <yugaType.Yuga<"minMax"> | null>((found && items.get(found)) ?? found ?? null);
    };

    yuga.min = (...args: Args) => extreme(args, -1);

    yuga.max = (...args: Args) => extreme(args, 1);

    yuga.median = (...args: Args) => extreme(args, 0);
  },
});
