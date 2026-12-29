import { defineAddon, type yuga, type Addon } from "yugajs";
import { isoWallOf } from "../../internal.js";

declare module "yugajs" {
  export namespace yuga {
    /**
     * What the conversions addon adds to the types of a factory that has it.
     */
    export interface AddonKinds<Ids extends string> {
      conversions: {
        Yuga: {
          /**
           * Get the number of seconds since the Unix Epoch, floored.
           *
           * NOTE: Equivalent to `Math.floor(yuga().valueOf() / 1000)`. `NaN` when invalid.
           */
          unix(): number;

          /**
           * The `Temporal.Instant` of the instance, `null` when invalid.
           */
          toInstant(): Temporal.Instant | null;

          /**
           * The `Temporal.PlainDate` of the instance's date in its time zone, `null` when invalid.
           */
          toPlainDate(): Temporal.PlainDate | null;
        };
        Valid: {
          toInstant(): Temporal.Instant;
          toPlainDate(): Temporal.PlainDate;
        };
      };
    }
  }
}

/**
 * Adds `unix()`, `toInstant()` and `toPlainDate()`: an instance as Unix seconds, a
 * `Temporal.Instant` and a `Temporal.PlainDate`. `yugajs/addons/conversions`.
 *
 * NOTE: Without it, `valueOf()` is the epoch milliseconds, `toTemporal()` the
 * `Temporal.ZonedDateTime` (`toInstant()` is `toTemporal()?.toInstant()`, `toPlainDate()` is
 * `toTemporal()?.toPlainDate()`) and `yuga.unix(seconds)` is in core.
 */
export const conversions: Addon<undefined, "conversions"> = defineAddon<undefined, "conversions">(
  (_, Class) => {
    const prototype = <yuga.Mutable<"conversions">>Class.prototype;

    prototype.unix = function (this: yuga.Yuga) {
      return Math.floor(this.valueOf() / 1e3);
    };

    prototype.toInstant = function (this: yuga.Yuga) {
      // NOTE: The same as `toTemporal().toInstant()`, with the nanoseconds.
      return this.$v
        ? Temporal.Instant.fromEpochNanoseconds(BigInt(this.$e) * 1_000_000n + BigInt(this.$n))
        : null;
    };

    prototype.toPlainDate = function (this: yuga.Yuga) {
      // NOTE: The date of the real moment: in another calendar (`yugajs/addons/chronology`) the
      // instance's own fields are the calendar's, and an instance with periods (`yugajs/addons/periods`)
      // has the custom day (before its start it is the day before), `withoutPeriods` is the real one.
      // Read when called, so the order the addons are installed in doesn't matter.
      const real: yuga.Yuga =
        (<yuga.Yuga & { withoutPeriods?(): yuga.Yuga }>this).withoutPeriods?.() ?? this;
      const [y, M, D] = isoWallOf(real);

      return this.$v ? new Temporal.PlainDate(y, M + 1, D) : null;
    };
  }
);
