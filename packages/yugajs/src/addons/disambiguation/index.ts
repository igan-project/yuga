import { defineAddon, type yuga, type Addon } from "yugajs";

/**
 * Temporal's choices for a wall clock that a time zone skips (a spring forward) or repeats (a fall
 * back):
 *
 * - `"compatible"` (the default): the earlier of a repeated time, and a skipped time moves forward.
 * - `"earlier"`: the earlier of a repeated time, and a skipped time moves back by the gap.
 * - `"later"`: the later of a repeated time, and a skipped time moves forward by the gap.
 * - `"reject"`: an invalid instance, whose `reason` is `"skipped-time"` or `"repeated-time"`.
 */
export type Disambiguation = "compatible" | "earlier" | "later" | "reject";

declare module "yugajs" {
  export namespace yuga {
    /**
     * What the disambiguation addon adds to the types of a factory that has it.
     */
    export interface AddonKinds<Ids extends string> {
      disambiguation: {
        Requires: "disambiguation";
        Options: {
          /**
           * The moment of a wall clock that the time zone skips or repeats, see `Disambiguation`.
           * Moments (numbers, dates, instants, text with an offset) have one already, it changes
           * nothing for them.
           *
           * @example
           *   yuga("2026-11-01 01:30", { zone: "America/New_York", disambiguation: "later" });
           */
          disambiguation?: Disambiguation | undefined;
        };
      };
    }
  }
}

/**
 * The `$n` of an instance that was rejected (see `reason`).
 */
const SKIPPED = -4;
const REPEATED = -5;

/**
 * The earlier and the later reading of text with an RFC 9557 annotation (`[Europe/Paris]`), which
 * Temporal reads in that zone. `undefined` for other text, and what Temporal can't read (a week
 * date of `yugajs/addons/iso`, whose own reader ignores the choice).
 */
const annotated = ({
  parsable,
  format,
}: yuga.Config): [Temporal.ZonedDateTime, Temporal.ZonedDateTime] | undefined => {
  if (!format && typeof parsable === "string" && parsable.endsWith("]")) {
    try {
      return [
        Temporal.ZonedDateTime.from(parsable, { disambiguation: "earlier" }),
        Temporal.ZonedDateTime.from(parsable, { disambiguation: "later" }),
      ];
    } catch {}
  }

  return undefined;
};

/**
 * Temporal's `disambiguation` for the readers that take options: `yuga(text, { zone,
 * disambiguation: "earlier" })`.
 *
 * ```ts
 * import { disambiguation } from "yugajs/addons/disambiguation";
 *
 * const f = yuga.with(disambiguation);
 * f("2026-11-01 01:30", { zone: "America/New_York", disambiguation: "reject" }).isValid(); // false
 * ```
 */
export const disambiguation: Addon<undefined, "disambiguation"> = defineAddon<
  undefined,
  "disambiguation"
>((_, { prototype }, factory) => {
  const { $ } = factory;

  // NOTE: Core's getter, or an addon's that was installed before.
  let owner: object = prototype;
  while (!Object.hasOwn(owner, "reason")) owner = <object>Object.getPrototypeOf(owner);
  const reason = <() => yuga.Yuga.Reason | null>(
    Object.getOwnPropertyDescriptor(owner, "reason")!.get
  );

  Object.defineProperty(prototype, "reason", {
    configurable: true,
    get(this: yuga.Yuga & { readonly $n: number }) {
      const found = reason.call(this);

      // NOTE: A valid instance has nanoseconds in `$n`, never below 0.
      return this.$n === SKIPPED
        ? "skipped-time"
        : this.$n === REPEATED
          ? "repeated-time"
          : found;
    },
  });

  // NOTE: Looked up at each read, an addon installed later may wrap it.
  const parse = (config: yuga.Config, timeZone: string | undefined): number =>
    $.parse(config, timeZone);

  $.choose = (config, timeZone) => {
    const { disambiguation: mode } = <yuga.Config & { disambiguation?: Disambiguation }>config;

    if (mode !== "earlier" && mode !== "later" && mode !== "reject") {
      return undefined;
    }

    const dates = annotated(config);
    let wall = NaN;

    // NOTE: The wall clock is what's read in UTC. A wall clock moves with the zone it's read in,
    // by exactly an hour an hour away: a moment stays, and so does what is unreadable.
    if (!dates) {
      wall = parse(config, "UTC");

      if (wall - parse(config, "+01:00") !== 36e5) return undefined;
    }

    // NOTE: Last, it leaves what it read on the config (nanoseconds, why it failed).
    const epoch = parse(config, timeZone);

    if (epoch !== epoch) return epoch;

    let earlier: number;
    let later: number;
    let repeated: boolean;

    if (dates) {
      const [first, last] = dates;

      earlier = first.epochMilliseconds;
      later = last.epochMilliseconds;
      // NOTE: A repeated time is the same wall clock twice, a skipped one is moved either way.
      repeated = first.toPlainDateTime().equals(last.toPlainDateTime());
    } else {
      // NOTE: As Temporal: the offsets a day before and after are those of any transition around
      // the wall clock. A time that has one of the two, and only one, happens once.
      const zone = timeZone ?? factory.tz.guess();
      const offsetAt = (at: number): number => $.offsetWindow(at, zone)[2];
      const before = wall - offsetAt(wall - 864e5);
      const after = wall - offsetAt(wall + 864e5);

      repeated = offsetAt(before) === wall - before;

      if (before === after || repeated !== (offsetAt(after) === wall - after)) return epoch;

      earlier = Math.min(before, after);
      later = Math.max(before, after);
    }

    if (earlier === later) return epoch;
    if (mode === "earlier") return earlier;
    if (mode === "later") return later;

    (<{ $n?: number }>config).$n = repeated ? REPEATED : SKIPPED;

    return NaN;
  };
});
