import "yugajs";

declare module "yugajs" {
  export namespace yuga {
    export namespace Fields {
      /**
       * The marker of the class, made to check if a type provided is an instance of Yuga.
       *
       * @constant true
       */
      export type Marker = "$isYugaClass";

      /**
       * A boolean that marks the Yuga class and valid (not "Invalid Date").
       */
      export type Valid = "$v";

      /**
       * Milliseconds since the Unix Epoch, `NaN` when invalid (`yuga(null)`, "Invalid Date").
       */
      export type Epoch = "$e";

      /**
       * The nanoseconds past `$e`, 0 to 999,999 (0 when invalid).
       */
      export type Nanoseconds = "$n";

      /**
       * The IANA time zone, `undefined` is the system's (followed the same as `Date` does).
       *
       * NOTE: `undefined`, not `null` like the public API: it is the optional argument of every
       * internal that takes a zone (`create`, `fromWall`…), and `null` would be a time zone to
       * check on every call.
       */
      export type Zone = "$z";

      /**
       * The name of the locale (`"en"`), the factory's locale when the instance was created.
       */
      export type Locale = "$l";

      /**
       * The calendar of the instance, its chronology (`"iso8601"`, `"hebrew"`…): the factory's when
       * the instance was created, ISO without `yugajs/addons/chronology`. Apart from the locale,
       * which is the language only.
       */
      export type Chronology = "$k";

      /**
       * The zoned date time of `$e` in `$z`, `null` when invalid. Built on access, instances don't
       * keep it.
       */
      export type Temporal = "$T";

      /**
       * The week of the year, a getter only `yugajs/addons/weeks` adds (`undefined` without it).
       */
      export type Week = "w";

      export type Values = Record<Exclude<Unit.Short, Week>, number>;

      export type Accessors = Record<Exclude<Unit.Long, "week">, () => number>;
    }

    /**
     * The members of an instance that aren't public API: the short getters (`y M D h m s ms d q`,
     * and `w` with `yugajs/addons/weeks`, fast reads of the unit fields) and the state (`$e $z $l
     * $k $T`, `$v`, the marker). Core and addons read them, apps shouldn't. They aren't on
     * `yuga.Yuga`: an addon (or an app) opts in with `import type {} from
     * "yugajs/declarations/internal"`.
     *
     * NOTE: `D` (date) references the month date, while `d` (day) references the weekday (0 is
     * Sunday). `M` is 0-indexed. All of them are `NaN` when invalid.
     */
    export interface Internals extends Readonly<
      Record<Fields.Marker, true> &
        Record<Fields.Epoch, number> &
        Record<Fields.Nanoseconds, number> &
        Record<Fields.Zone, string | undefined> &
        Record<Fields.Locale, string> &
        Record<Fields.Chronology, string> &
        Record<Fields.Temporal, globalThis.Temporal.ZonedDateTime | null> &
        Record<Fields.Valid, boolean> &
        Fields.Values &
        Partial<Record<Fields.Week, number>>
    > {}

    // NOTE: The long unit methods only, the rest of `Internals` is hidden from the public type.
    export interface Fields<Ids extends string = never> extends Readonly<Fields.Accessors> {}
  }
}
