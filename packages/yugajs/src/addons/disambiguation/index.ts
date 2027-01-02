import { defineAddon, type yuga, type Addon } from "yugajs";
import { offsetString } from "../../text.js";

/**
 * Temporal's choices for a wall clock that a time zone skips (a spring forward) or repeats (a fall
 * back):
 *
 * - `"compatible"` (the default): the earlier of a repeated time, and a skipped time moves forward. A
 *   strict format refuses a skipped time unless the choice is given.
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
           * nothing for them. It is read with the value only: setters and other later changes work
           * as without it, and text only `Date` reads is in the system's time zone.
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

const DAY = 864e5;

/**
 * Text `Date` reads that names its own offset or zone.
 */
const OWN_ZONE =
  /:\d\d[\d.]*\s*(?:[ap]\.?m\.?\s*)?[+-]\d|\b(?:gmt|utc?|[ecmp][sd]t)\b|(?:\b|\d)z\b/i;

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
>({
  id: "disambiguation",
  install({ Class: { prototype }, yuga: factory }) {
    const { $ } = factory;

    // NOTE: On core's prototype, which every factory's class inherits from: one without the addon
    // reads the reason of a date it's given too.
    let owner: object = prototype;
    for (let at: object | null = prototype; at; at = <object | null>Object.getPrototypeOf(at))
      if (Object.hasOwn(at, "reason")) owner = at;

    const reason = <{ (this: object): yuga.Yuga.Reason | null; refuses?: true }>(
      Object.getOwnPropertyDescriptor(owner, "reason")!.get
    );

    if (!reason.refuses) {
      const get = function (this: yuga.Yuga & { readonly $n: number }) {
        const found = reason.call(this);

        // NOTE: A valid instance has nanoseconds in `$n`, never below 0.
        return this.$n === SKIPPED
          ? "skipped-time"
          : this.$n === REPEATED
            ? "repeated-time"
            : found;
      };

      Object.defineProperty(owner, "reason", {
        configurable: true,
        get: Object.assign(get, { refuses: true }),
      });
    }

    $.choose = (config, timeZone) => {
      const {
        disambiguation: mode,
        parsable,
        format,
        strict,
      } = <yuga.Config & { disambiguation?: Disambiguation }>config;

      // NOTE: "compatible" is what's read anyway, but a strict format refuses a skipped time.
      if (
        mode !== "earlier" &&
        mode !== "later" &&
        mode !== "reject" &&
        !(mode === "compatible" && strict)
      ) {
        return undefined;
      }

      const text = typeof parsable === "string" ? ($.preparse?.(parsable, config) ?? parsable) : "";
      const probe = { ...config };
      let zone = timeZone ?? factory.tz.guess();

      // NOTE: An RFC 9557 annotation: the wall clock is the text before it, in its zone.
      if (!format && text.endsWith("]")) {
        probe.parsable = text.slice(0, text.indexOf("["));
        // NOTE: `||`, an unknown one is `""` (no zone option then, or it reads as invalid).
        zone = $.zoneOf?.({ parsable: text }) || zone;
      }

      // NOTE: The wall clock is what's read at an offset, the zone's of now: what the input leaves
      // out of the date is today's there. A wall clock moves with the offset it's read at, by exactly
      // an hour an hour away (days apart when the hour crosses midnight): a moment stays, and so
      // does what is unreadable. Read from a copy, a reader may write on the config.
      const minutes = $.offsetWindow(Date.now(), zone)[2] / 6e4;
      const readAt = (offset: number): number => $.parse({ ...probe }, offsetString(offset, ":"));
      const first = readAt(minutes);
      const moved = (((first - readAt(minutes + 60)) % DAY) + DAY) % DAY === 36e5;
      let wall = moved ? first + minutes * 6e4 : NaN;
      // NOTE: Last, it leaves what it read on the config (nanoseconds, why it failed).
      const epoch = $.parse(config, timeZone);
      // NOTE: Text only `Date` reads: in the system's time zone, whichever zone is asked for. It reads
      // the wall clock itself as UTC with " UTC" after it.
      const native = !moved && !format && first === epoch && !OWN_ZONE.test(text);

      if (native) {
        wall = Date.parse(`${text} UTC`);
        zone = factory.tz.guess();
      }

      // NOTE: A strict format refuses a skipped time, its wall clock reads back as another.
      if (wall !== wall || (epoch !== epoch && !strict)) return epoch;

      // NOTE: As Temporal: the offsets a day before and after are those of any transition around
      // the wall clock. A time that has one of the two, and only one, happens once.
      const offsetAt = (at: number): number => $.offsetWindow(at, zone)[2];
      const before = wall - offsetAt(wall - DAY);
      const after = wall - offsetAt(wall + DAY);
      const repeated = offsetAt(before) === wall - before;

      if (
        before === after ||
        repeated !== (offsetAt(after) === wall - after) ||
        // NOTE: `Date` takes the offset before, as "compatible": another moment was not read so.
        (native && epoch !== before) ||
        (repeated && epoch !== epoch)
      ) {
        return epoch;
      }

      // NOTE: Temporal's "compatible" is at the offset before, for both.
      if (mode === "compatible") return before;
      if (mode === "earlier") return Math.min(before, after);
      if (mode === "later") return Math.max(before, after);

      (<{ $n?: number }>config).$n = repeated ? REPEATED : SKIPPED;

      return NaN;
    };
  },
});
