import { defineAddon, type yuga as yugaType, type Addon } from "yugajs";
import { recurrence as recurrenceAddon } from "yugajs/addons/recurrence";
import type {
  Compiled,
  Engine,
  Profile,
  Progression,
  Progressions,
  Rule,
  Shape,
} from "../recurrence/types.js";

const { floor: mathFloor, max: mathMax, min: mathMin } = Math;

declare module "yugajs" {
  export namespace yuga {
    /**
     * The result of `conflicts`, see `Recurrence#conflicts`.
     */
    export interface RecurrenceConflict<
      Ids extends string = never,
      K extends RecurrenceKind = "zoned",
    > {
      /**
       * Whether the two rules share an instant, or their windows overlap.
       */
      conflict: boolean;
      /**
       * Whether the search reached an answer: `false` when a calculation or a generation stopped at
       * its caps, `conflict` is then `false` but the rules may conflict.
       */
      decided: boolean;
      /**
       * The first shared instant, or the start of the first overlap, `null` without a conflict. A
       * date or a date-time when neither rule has a time zone.
       */
      at: RecurrenceValues<Ids>[K] | null;
      /**
       * How the result was found: by arithmetic on the rules, or by generating their occurrences.
       */
      method: "calculated" | "generated";
    }

    /**
     * A pair of rules of `yuga.recurrence.conflicts` with their result.
     */
    export interface RecurrencePair<
      Ids extends string = never,
      K extends RecurrenceKind = "zoned",
    > extends RecurrenceConflict<Ids, RecurrenceMeetKind<K, K>> {
      /**
       * The rule that comes first in the list.
       */
      a: Recurrence<Ids, K>;
      /**
       * The rule that comes after `a` in the list.
       */
      b: Recurrence<Ids, K>;
    }

    /**
     * The kind of `at` for rules of the kinds `A` and `B`: a rule without a time zone is read in
     * the zone of one with.
     */
    export type RecurrenceMeetKind<
      A extends RecurrenceKind,
      B extends RecurrenceKind,
    > = A extends "zoned"
      ? "zoned"
      : B extends "zoned"
        ? "zoned"
        : A extends "date-time"
          ? "date-time"
          : B extends "date-time"
            ? "date-time"
            : "date";

    /**
     * What the recurrence-conflicts addon adds to the types of a factory that has it (and the
     * recurrence addon it installs): `conflicts` on the rules and on `yuga.recurrence`.
     */
    export interface AddonKinds<Ids extends string> {
      recurrenceConflicts: {
        Requires: Id;
        Factory: {
          recurrence: {
            /**
             * Every pair of a list of rules that conflicts, or whose conflict is undecided
             * (`decided` is `false`), with the result of `a.conflicts(b)`: `a` is the rule that
             * comes first in the list, `b` one after it. The pairs that are decided not to conflict
             * are left out. In order: by the position of `a`, then of `b`. The rules themselves are
             * in the pairs, not their positions.
             *
             * An entry that isn't a rule pairs with every other with `decided` `false`, as the
             * single form gives for an argument that isn't a rule. Not a list: no pairs.
             *
             * Faster than calling `conflicts` on every pair: what a rule is calculated from is read
             * once, and the pairs that are on other times of the day are decided without a search
             * (a sweep of the times of the day finds the ones that meet).
             *
             * @example
             *   ```ts
             *   const rule = (time: string) => yuga.recurrence("FREQ=DAILY;COUNT=3", `2024-01-01 ${time}`);
             *   const [standup, review, lunch] = [rule("09:00"), rule("09:00"), rule("12:00")];
             *   yuga.recurrence
             *   .conflicts([standup, review, lunch].filter((made) => made.isValid()))
             *   .map(({ a, b, at }) => [a, b, at]);
             *   ```
             */
            conflicts<R extends readonly AnyRecurrence[]>(
              rules: R
            ): RecurrencePair<Ids, R[number]["kind"]>[];
          };
        };
        Recurrence: {
          /**
           * Whether this rule and another share an instant, to the millisecond. It needs no other
           * addon and works across time zones.
           *
           * With a `duration` on a rule its occurrences are windows, `[start, start + duration)`,
           * and two conflict when their windows overlap (one that ends exactly where the other
           * starts doesn't, as `Interval#overlaps` of the interval addon) or start together. A rule
           * without a `duration` has occurrences of no length: they conflict with a window that
           * holds them (at its start, not at its end) and with an occurrence at the same moment. An
           * all-day rule without a `duration` lasts one calendar day (RFC 5545), from the start of
           * the day to the start of the next, as in `contains` and `intervals`.
           *
           * The result tells how it was found, `method`. `"calculated"`: by arithmetic on the
           * rules, without generating their occurrences (the steps of two rules meet where a linear
           * congruence has a solution), so the cost doesn't grow with the distance to the conflict
           * or the `count` of a rule, and an endless rule that never meets the other is `decided`.
           * Calculated: yearly, monthly, weekly, daily, hourly, minutely and secondly rules with
           * `INTERVAL`, `BYDAY` (nth weekdays too), `BYMONTH`, `BYMONTHDAY` (negative too),
           * `BYYEARDAY`, `BYWEEKNO`, `BYHOUR`, `BYMINUTE` and `BYSECOND` (an hourly or faster
           * rule's are filters of its steps), `until`, `count` (with `includeStart` too),
           * `BYSETPOS` (by the picks of each period), all-day rules, `dates` and `exclude`,
           * durations (of days too), in any time zone. The calendar's days are walked (a month or a
           * year at a time, not occurrence by occurrence), and the hours around each clock change
           * of a time zone, and around each extra date, are resolved by arithmetic on the wall
           * clocks, a gap and a repeated hour exactly as `all()` does. A calculation has a work
           * cap: a pair that needs more (a count too long to walk within the cap, a cycle with too
           * many moments to meet, a range with too many clock changes) gives up, with `decided`
           * `false` and `method` `"calculated"`; it is never generated instead, so the cost of a
           * call is bounded. `"generated"`: a pair of finite rules of at most 32 occurrences
           * together (generating is as fast), and what a calculation doesn't cover (an hourly or
           * faster rule with `BYSETPOS`), by generating both rules and merging them, up to the
           * safety caps.
           *
           * `decided` is `false` when a calculation stopped at its work cap, or a generation at the
           * safety caps (`maximumOccurrences`, or the end of the search of a rule in a calendar
           * other than the Gregorian one at `maximumIterations` or `maximumCandidates`, or of any
           * rule at a cap that is set) before it reached the end of both rules, e.g. two generated
           * rules without an end that never meet: then `conflict` is `false` and `at` is `null`,
           * the rules may still conflict later. A calculation ignores the safety caps of the rules
           * (it can find a conflict later than `all()` would reach). It is also `false` for an
           * invalid rule, or an argument that isn't a rule.
           *
           * A rule without a time zone (dates or date-times) is read in the zone of the other rule,
           * the same clock times there; two without one compare their clock times.
           *
           * @returns `at` is the first shared instant, or the start of the first overlap (the later
           *   start of the two windows), `null` without a conflict.
           */
          conflicts<T extends { readonly kind: RecurrenceKind }, O extends AnyRecurrence>(
            this: T,
            other: O
          ): RecurrenceConflict<Ids, RecurrenceMeetKind<T["kind"], O["kind"]>>;
          /**
           * Whether this rule conflicts with each of a list of rules: an array of the same length
           * as the list, `results[i]` the same as `conflicts(rules[i])` (the single form), a result
           * for each rule, conflicts or not. An entry that isn't a rule gives what the single form
           * gives for an argument that isn't one (`decided` is `false`).
           *
           * Faster than calling the single form in a loop when the rules are many: what a rule is
           * calculated from is read once, and a rule that is on other times of the day than this
           * one is decided without a search.
           */
          conflicts<
            T extends { readonly kind: RecurrenceKind },
            R extends readonly AnyRecurrence[],
          >(
            this: T,
            rules: R
          ): RecurrenceConflict<Ids, RecurrenceMeetKind<T["kind"], R[number]["kind"]>>[];
        };
      };
    }
  }
}

// NOTE: The solver's helpers that read nothing of the factory are in the install function too (as in
// `recurrence`).
/* oxlint-disable unicorn/consistent-function-scoping */
// NOTE: The ids of the instances the engine makes (see `types.ts`), and the ones this addon adds.
type Base = "recurrence" | "zoneNames" | "bounds" | "format" | "locales" | "setters" | "plain";
type Id = "recurrenceConflicts" | Base;

type Conflict = yugaType.RecurrenceConflict<Id>;

// NOTE: A rule with `conflicts`, the one this addon installs.
interface Recurrence extends Rule {
  $k: "date" | "date-time" | undefined;
  $z(zone: string): Recurrence;
  $sk(): { $e: number }[];
  $out(date: yugaType.Yuga<Id>): yugaType.Yuga<Id>;
  timeZoneId: string;
  conflicts(other: yugaType.AnyRecurrence): Conflict;
  conflicts(rules: readonly yugaType.AnyRecurrence[]): Conflict[];
}

/**
 * Tells whether two recurrence rules share an instant (`rule.conflicts(other)`), and every pair of
 * a list that does (`yuga.recurrence.conflicts(rules)`), by arithmetic and calendar walks on the
 * rules, without generating their occurrences where it can.
 *
 * ```ts
 * import { yuga as base } from "yugajs";
 * import { recurrenceConflicts } from "yugajs/addons/recurrence-conflicts";
 * const yuga = base.with(recurrenceConflicts);
 * ```
 *
 * NOTE: Installs the `recurrence` addon (`yugajs/addons/recurrence`).
 */
export const recurrenceConflicts: Addon<undefined, Id> = defineAddon<undefined, Id>({
  id: "recurrenceConflicts",
  requires: [recurrenceAddon],
  install({ yuga: factory }) {
    const { offsetWindow } = factory.$;
    const engine = <typeof factory.recurrence & { $p: Recurrence; $e: Engine }>factory.recurrence;
    const [RuleClass, stream, endless, dateIn, readCut, clearCut, tools] = engine.$e;
    const Recurrence = <
      new (
        input: string | yugaType.RecurrenceOptions,
        start?: yugaType.Parsable<Id>,
        strict?: boolean
      ) => Recurrence
    >RuleClass;
    const margin = 2.592e8;
    // NOTE: Test hooks (`yuga.recurrence.$x`): `force` makes `conflicts` generate (the oracle of the
    // tests), `work` counts the occurrences it generated, `cap` is the work a calculation does before
    // it gives up (`maxEffort` of the calculation; tests lower it to reach the cap).
    // NOTE: The longest list `conflicts` reads (a longer one, such as a sparse array of 2^32 - 1 holes,
    // would take unbounded time and memory): it gives no results.
    const listCap = 1e5;

    const [
      hooks,
      endOf,
      profileOf,
      dayOk,
      patternIn,
      nextOk,
      calendarIn,
      calcOf,
      windowsOf,
      piecesOf,
      wallsOf,
      cycleOf,
      gcd,
      isList,
      ascending,
      mod,
    ] = tools;

    const ceilDiv = (a: bigint, b: bigint): bigint => (a + b - 1n) / b;

    const mod2 = (a: bigint, b: bigint): bigint => ((a % b) + b) % b;

    const inverse = (a: bigint, m: bigint): bigint => {
      let [oldR, r, oldS, s] = [mod2(a, m), m, 1n, 0n];

      while (r) {
        const q = oldR / r;

        [oldR, r, oldS, s] = [r, oldR - q * r, s, oldS - q * s];
      }

      return mod2(oldS, m);
    };

    const horizon = 146097 * 864e5;

    const farthest = 8.64e15 + 1;

    type Span = [start: number, end: number];

    /**
     * The window of an occurrence of a rule.
     */
    const spanOf = (rule: Recurrence, instance: yugaType.Yuga<Base>): Span => [
      instance.$e,
      rule.$f(instance),
    ];

    /**
     * The first two windows, one of each list, that conflict (the same moment, or overlapping
     * windows), whose later start is at or after `from`.
     */
    const meet = (
      listA: readonly Span[],
      listB: readonly Span[],
      from = -Infinity
    ): [Span, Span] | null => {
      for (let i = 0, j = 0; i < listA.length && j < listB.length;) {
        const [x, ex] = listA[i]!;
        const [y, ey] = listB[j]!;

        if (((x < ey && y < ex) || x === y) && mathMax(x, y) >= from) return [listA[i]!, listB[j]!];

        // NOTE: At a tie the longer window (the earlier start) goes on, an instant at its end meets the
        // next ones.
        if (ex < ey || (ex === ey && x < y)) i++;
        else j++;
      }

      return null;
    };

    /**
     * The first moments `a` and `b` of two sets of progressions (in epochs, of their time zones'
     * offsets in a piece) that conflict, in the ranges `[pa, qa)` and `[pb, qb)`, as `[at, a, b]`:
     * `a - b` is 0, or in `(-la, lb)` (windows of the lengths `la` and `lb`). `false` for too many
     * differences to try, `null` for none.
     *
     * NOTE: Arithmetic only: the moments of two progressions meet where `a = base + i * step` and
     * `b = base' + j * step'` differ by `d`, a linear congruence in `i` (Chinese remainder theorem,
     * `d` is a multiple of the gcd of the steps from the difference of the bases).
     */
    const solve = (
      listA: Progression[],
      listB: Progression[],
      offsets: [number, number],
      lengths: [number, number],
      [pa, qa]: [number, number],
      [pb, qb]: [number, number],
      [from, to]: [number, number]
    ): [number, number, number] | null | false => {
      let best: [number, number, number] | null = null;
      const [la, lb] = lengths.map(BigInt) as [bigint, bigint];

      for (const [baseA, stepA] of listA) {
        for (const [baseB, stepB] of listB) {
          const sa = BigInt(stepA);
          const sb = BigInt(stepB);
          const ba = BigInt(baseA - offsets[0]);
          const bb = BigInt(baseB - offsets[1]);
          const g = gcd(sa, sb);
          const period = sb / g;
          const inverseA = inverse(sa / g, period);
          const differences: bigint[] = [];
          const lowest = 1n - la;

          // NOTE: The differences in the windows that fit the bases (a multiple of g apart), and 0.
          for (let d = lowest + mod2(ba - bb - lowest, g); d < lb; d += g) {
            if (differences.push(d) > 256) return false;
          }

          if (!differences.includes(0n) && (ba - bb) % g === 0n) differences.push(0n);

          for (const d of differences) {
            // NOTE: Both in their ranges, the later one in `[from, to)`, so the earlier at least
            // `from` less (the lengths of the windows of the reach).
            const dd = Number(d);
            const low = BigInt(mathMax(pa, pb + dd, Number(bb + d), from - mathMax(0, -dd)));
            const high = BigInt(mathMin(qa, qb + dd, to, to + dd));

            if (low >= high) continue;

            // NOTE: i * sa = d + bb - ba (period sb).
            const first = mod2(((d + bb - ba) / g) * inverseA, period);
            const least = low > ba ? ceilDiv(low - ba, sa) : 0n;
            const i = least + mod2(first - least, period);
            const a = ba + i * sa;

            if (a < high) {
              const at = Number(a > a - d ? a : a - d);

              if (!best || at < best[0]) best = [at, Number(a), Number(a - d)];
            }
          }
        }
      }

      return best;
    };

    /**
     * About how many moments a shape has in a millisecond: its steps, less the share its hour,
     * minute and second parts keep (a calendar rule is the sparsest).
     */
    const rateOf = (shape: Shape): number => {
      if (!isList(shape)) return 0;

      const rule = shape.rule;
      const share =
        (rule?.byHour ? rule.byHour.length / 24 : 1) *
        (rule && rule.f > 4 && rule.byMinute ? rule.byMinute.length / 60 : 1) *
        (rule && rule.f > 5 && rule.bySecond ? rule.bySecond.length / 60 : 1);

      return shape.reduce((sum, [, step]) => sum + 1 / step, 0) * share;
    };

    /**
     * The offsets of a time zone from `from` to `to`.
     */
    const offsetsIn = (zone: string, from: number, to: number): number[] => {
      const offsets: number[] = [];

      for (let window = offsetWindow(from, zone); ; window = offsetWindow(window[1], zone)) {
        offsets.push(window[2]);

        if (!(window[1] < to)) return offsets;
      }
    };

    /**
     * Whether a time of day (milliseconds into it) passes the hour, minute and second parts of a
     * filtered rule.
     */
    const todOk = (rule: Compiled, into: number): boolean =>
      (!rule.byHour || rule.byHour.includes(mathFloor(into / 36e5))) &&
      !(rule.f > 4 && rule.byMinute && !rule.byMinute.includes(mathFloor(into / 6e4) % 60)) &&
      !(rule.f > 5 && rule.bySecond && !rule.bySecond.includes(mathFloor(into / 1e3) % 60));

    /**
     * The moments two rules' progressions share, as `[t0, step, classes, valid]`: from the first of
     * them `t0` every `step`, the times of a day they have repeat every `classes` of them, and
     * `valid` are the ones (from 0) that pass the hour, minute and second parts of the filters (see
     * `solveFiltered`). `null` for none (or none within the ranges).
     */
    const sharedOf = (
      both: Progressions[],
      [progA, progB]: [Progression, Progression],
      offsets: [number, number],
      ranges: [number, number][],
      window: [number, number],
      memo: Map<string, number[]>
    ): [number, number, number, number[]] | null | false => {
      const meeting = solve([progA], [progB], offsets, [0, 0], ranges[0]!, ranges[1]!, window);

      if (!meeting) return meeting;

      const t0 = meeting[0];
      const common =
        (BigInt(progA[1]) / gcd(BigInt(progA[1]), BigInt(progB[1]))) * BigInt(progB[1]);
      const step = Number(common);
      const classes = 864e5 / Number(gcd(common, 86400000n));

      // NOTE: Moments more than 2^52 ms apart are too far to tell: generated.
      if (!(step < 2 ** 52)) return false;

      // NOTE: The classes that pass depend on the time of day of `t0` and the offsets only, the same
      // in most periods of a time zone: kept for the search.
      const key = `${mod(t0, 864e5)}|${offsets}|${step}|${progA}|${progB}`;
      let valid = memo.get(key);

      if (!valid) {
        valid = [];
        hooks.effort += classes;

        for (let k = 0; k < classes; k++) {
          if (
            both.every(
              (list, side) =>
                !list.rule || todOk(list.rule, mod(t0 + k * step + offsets[side]!, 864e5))
            )
          ) {
            valid.push(k);
          }
        }

        memo.set(key, valid);
      }

      return [t0, step, classes, valid];
    };

    /**
     * Whether windows of lengths over many steps of two progressions need many differences to meet
     * (`solveFiltered` tries each): over 64 are walked instead (`solveWalls`).
     */
    const manyDifferences = (
      listA: Progressions,
      listB: Progressions,
      [la, lb]: [number, number]
    ) =>
      // NOTE: A list without progressions has no moments, nothing to try.
      !!listA.length &&
      !!listB.length &&
      (la + lb) /
        Number(
          gcd(
            BigInt(mathMin(...listA.map(([, step]) => step))),
            BigInt(mathMin(...listB.map(([, step]) => step)))
          )
        ) >
        64;

    /**
     * The first moment `t` of two rules that conflict (instants), when one of them is an hourly or
     * faster rule with a filter, as `[t, t, t]`; `null` for none, `false` for too much work.
     *
     * NOTE: Per pair of progressions the common moments are one progression (`t0 + n * step`, the
     * Chinese remainder theorem, see `solve`). The times of a day it has repeat every `classes` of
     * them, so the hour, minute and second parts are tested once for each of the `classes` (at most
     * 86,400), the moments of a class are `step * classes` apart (whole days), and only the days
     * they fall on are tested by the day parts. Nothing is walked moment by moment.
     */
    const solveFiltered = (
      listA: Progressions,
      listB: Progressions,
      offsets: [number, number],
      [la, lb]: [number, number],
      rangeA: [number, number],
      rangeB: [number, number],
      [from, to]: [number, number],
      memo: Map<string, number[]>
    ): [number, number, number] | null | false => {
      const pair = [listA, listB];
      let found: [number, number, number] | null = null;
      let best = Infinity;

      for (const progA of listA) {
        for (const progB of listB) {
          // NOTE: With windows, `a - b` is a difference `d` in `(-la, lb)` (or 0) that the bases and
          // steps allow (as in `solve`): for each, `b + d` is a progression met as instants, `a` at
          // a moment `t` and `b` at `t - d`.
          const gap = Number(gcd(BigInt(progA[1]), BigInt(progB[1])));
          const base = progA[0] - offsets[0] - (progB[0] - offsets[1]);
          const lowest = 1 - la;
          const differences: number[] = [];

          for (let d = lowest + mod(base - lowest, gap); d < lb; d += gap) {
            differences.push(d);
            if (++hooks.effort > hooks.cap) return false;
          }

          if (!differences.includes(0) && mod(base, gap) === 0) differences.push(0);

          for (const d of differences) {
            if (++hooks.effort > hooks.cap) return false;

            const shifted: [number, number] = [offsets[0], offsets[1] - d];
            const range: [number, number] = [rangeB[0] + d, rangeB[1] + d];
            // NOTE: The later of the two is in `[from, to)`.
            const window: [number, number] = d < 0 ? [from + d, to + d] : [from, to];
            const shared = sharedOf(pair, [progA, progB], shifted, [rangeA, range], window, memo);

            if (shared === false) return false;
            if (!shared) continue;

            const [t0, step, classes, valid] = shared;
            const high = mathMin(window[1], rangeA[1], range[1]);

            for (const k of valid) {
              // NOTE: The same time of each of the days (every `step * classes` moments).
              for (
                let t = t0 + k * step;
                t < high && t - mathMin(d, 0) < best;
                t += step * classes
              ) {
                if (++hooks.effort > hooks.cap) return false;
                if (both(pair, shifted, t)) {
                  best = t - mathMin(d, 0);
                  found = [best, t, t - d];

                  break;
                }
              }
            }
          }
        }
      }

      return found;
    };

    /**
     * Whether a moment is on a day that both rules' day parts keep.
     */
    const both = (rules: Progressions[], offsets: [number, number], t: number): boolean =>
      rules.every(
        (list, side) => !list.rule || dayOk(list.rule, mathFloor((t + offsets[side]!) / 864e5))
      );

    /**
     * The windows `[start, end]` of a rule's occurrences in `[from, to)`: its pattern (`patternIn`,
     * to its last one `last`) and its extra dates, less its `exclude`.
     */
    const spansOf = (
      recurrence: Recurrence,
      shape: Shape,
      last: number,
      from: number,
      to: number
    ): Span[] => {
      const rule = recurrence.$r;
      // NOTE: Only from its start to its last one, a range past them would be read for nothing. A
      // rule with no moments (`last` is `-Infinity`) still has its extra dates and its start.
      const [low, high] = [mathMax(from, rule.start - margin), mathMin(to, last + 1)];
      const epochs = new Set(
        low < high ? patternIn(recurrence, shape, low, high).filter((epoch) => epoch <= last) : []
      );

      // NOTE: perf, the dates are sorted, the ones of the range are found by halves (a rule can have
      // thousands).
      const { dates } = rule;
      let at = 0;

      for (let end = dates.length; at < end;) {
        const middle = (at + end) >> 1;

        if (dates[middle]!.$e < from) at = middle + 1;
        else end = middle;
      }

      for (; at < dates.length && dates[at]!.$e < to; at++) epochs.add(dates[at]!.$e);

      if (rule.includeStart && rule.start >= from && rule.start < to) epochs.add(rule.start);

      return [...epochs]
        .filter((epoch) => !rule.exclude.has(epoch))
        .toSorted(ascending)
        .map((epoch) => spanOf(recurrence, dateIn(rule, epoch)));
    };

    /**
     * The first moments `a` and `b` of two rules that conflict (`solve` for progressions), when one
     * of them is a calendar rule: its wall clocks are walked (in chunks) and each is looked up in
     * the other, by arithmetic when it is a progression, or by merging the walked wall clocks of
     * both.
     */
    const solveWalls = (
      shapes: Shape[],
      rules: Compiled[],
      offsets: [number, number],
      [la, lb]: [number, number],
      [pa, qa]: [number, number],
      [pb, qb]: [number, number],
      [from, to]: [number, number]
    ): [number, number, number] | null | false => {
      // NOTE: The one walked is the sparser: a calendar rule (a `BYSETPOS` one first), then, of two
      // lists of moments, the one with the fewer in a millisecond (`rateOf`), whatever its filter. The
      // other is looked up.
      const rank = (shape: Shape) => (shape === "periods" ? 3 : shape === true ? 2 : 0);
      const [rankA, rankB] = [rank(shapes[0]!), rank(shapes[1]!)];

      if (rankA < rankB || (rankA === rankB && !rankA && rateOf(shapes[0]!) > rateOf(shapes[1]!))) {
        const flipped = solveWalls(
          [shapes[1]!, shapes[0]!],
          [rules[1]!, rules[0]!],
          [offsets[1], offsets[0]],
          [lb, la],
          [pb, qb],
          [pa, qa],
          [from, to]
        );

        return flipped && [flipped[0], flipped[2], flipped[1]];
      }

      const [offA, offB] = offsets;
      // NOTE: The later one is at or after `from`, so `a` is less than a window before it.
      const lowA = mathMax(pa, from - mathMax(la, 1) + 1);
      const highA = mathMin(qa, to);
      const chunk = 3.2e11;
      // NOTE: The pairs found, and the earliest moment of them (the walk stops past it).
      const found: [number, number, number][] = [];
      let limit = Infinity;
      // NOTE: The earliest moment of the other list near a moment `a` of the one walked, as a pair.
      const lookUp = (a: number, limited: number): number => {
        const low = mathMax(a - mathMax(lb, 1) + 1, pb, a < from ? from : -Infinity);
        const earliest = nextOk(
          shapes[1] as Progressions,
          offB,
          low,
          mathMin(qb, to, a + mathMax(la, 1))
        );

        if (earliest < Infinity) {
          const at = mathMax(a, earliest);

          found.push([at, a, earliest]);

          return mathMin(limited, at);
        }

        return limited;
      };

      for (let c = lowA; c < highA && c < limit; c += chunk) {
        const stop = mathMin(c + chunk, highA);

        if (!isList(shapes[0]!)) {
          const walls = calendarIn(shapes[0]!, rules[0]!, offA, c, stop);

          hooks.effort += walls.length;

          if (!isList(shapes[1]!)) {
            const others = calendarIn(
              shapes[1]!,
              rules[1]!,
              offB,
              c - mathMax(lb, 1) + 1,
              mathMin(stop + la, qb, to)
            ).filter((wall) => wall >= pb);
            const pair = meet(
              walls.map((wall) => [wall, wall + la]),
              others.map((wall) => [wall, wall + lb]),
              from
            );

            if (pair) {
              const at = mathMax(pair[0][0], pair[1][0]);

              found.push([at, pair[0][0], pair[1][0]]);
              limit = mathMin(limit, at);
            }

            continue;
          }

          for (const a of walls) {
            if (a >= limit) break;
            if (++hooks.effort > hooks.cap) return false;

            limit = lookUp(a, limit);
          }

          continue;
        }

        // NOTE: The moments of a filtered rule, each passed by arithmetic (`nextOk`) and looked up at
        // once: a walk ends at the first pair, not at the end of the chunk.
        for (let a = c; (a = nextOk(shapes[0], offA, a, stop)) < Infinity; a++) {
          if (a >= limit) break;

          hooks.effort += 2;

          if (hooks.effort > hooks.cap) return false;

          limit = lookUp(a, limit);
        }
      }

      return found.toSorted((x, y) => x[0] - y[0])[0] ?? null;
    };

    // NOTE: A time zone's rules are read as the same after this epoch (2100), so a search of one cycle
    // (see `cycleOf`) from it covers every later year of a rule without an end.
    const stationary = Date.UTC(2100, 0, 1);

    /**
     * An upper bound of the number of occurrences of a rule: its `count`, or the periods up to its
     * `until` (with the days of a period, and its times), `Infinity` for a rule without an end.
     */
    const sizeOf = (recurrence: Recurrence): number => {
      const rule = recurrence.$r;
      const extra = rule.dates.length + +rule.includeStart;

      if (rule.count !== null) return rule.count + extra;
      if (!(rule.until < 253402300799999)) return Infinity;

      const unit = [366 * 864e5, 31 * 864e5, 6048e5, 864e5, 36e5, 6e4, 1e3][rule.f]!;
      const days = [366, 31, 7, 1, 1, 1, 1][rule.f]!;

      return (
        ((rule.until - rule.start) / (rule.interval * unit) + 1) * days * rule.times.length + extra
      );
    };

    /**
     * The most occurrences of two finite rules together that `conflicts` generates rather than
     * calculates. Measured (daily rules with a `COUNT`, warm): generating a pair costs about 0.03
     * us an occurrence, a calculation 1.6 us in UTC and 15 us in a time zone with transitions, so
     * up to about 32 occurrences (the break-even in UTC, the least) generating is as fast, and the
     * pair is read in full (`benchmarks/recurrence.bench.ts` has the rows).
     */
    const tiny = 32;

    // NOTE: A pair that took too much work (see `hooks.cap`), is too far to tell, or has no conflict
    // in a cycle it can't search is undecided, as a generated search that stopped at its caps. It is
    // never generated (the generator could take minutes on it).
    const giveUp = (): Conflict => ({
      conflict: false,
      decided: false,
      at: null,
      method: "calculated",
    });

    /**
     * The times of the day (UTC, in milliseconds, as arcs `[start, end)` of the circle of a day,
     * merged and in order) at which the occurrences of a rule are, an instant is an arc of 1
     * millisecond. `null` where they aren't known: a rule with a filter on its moments (hourly or
     * faster), extra dates, or a time zone with a clock change after its start, whose offsets
     * differ.
     *
     * NOTE: Two rules whose arcs don't meet never conflict, whatever the days: the windows of their
     * occurrences are on different times of the day (`conflicts` is decided without a search).
     */
    const arcsOf = (recurrence: Recurrence, profile: Profile): [number, number][] | null => {
      if (profile.arcs !== undefined) return profile.arcs;

      const rule = recurrence.$r;
      const [days, ms] = recurrence.$a || [0, 0];
      const length = days * 864e5 + ms;
      const times = length >= 0 ? timesOf(recurrence, profile) : undefined;
      const window = times ? offsetWindow(rule.start, rule.zone ?? factory.tz.guess()) : null;

      // NOTE: An offset that isn't a number (unknown) gives no arcs.
      profile.arcs =
        window && window[1] === Infinity && !Number.isNaN(window[2])
          ? arcsAt(times!, window[2], length)
          : null;

      return profile.arcs;
    };

    /**
     * The times of the day (wall clock) a rule's occurrences start at, `undefined` where they
     * aren't known: a filter on its moments, or extra dates.
     */
    const timesOf = (recurrence: Recurrence, profile: Profile): number[] | undefined => {
      const rule = recurrence.$r;
      const { shape } = profile;

      if (profile.nothing || rule.dates.length || rule.includeStart) return undefined;
      if (shape === true || shape === "periods") return calcOf(rule).times;

      return shape && !shape.rule && shape.every(([, step]) => step % 864e5 === 0)
        ? shape.map(([base]) => mod(base, 864e5))
        : undefined;
    };

    /**
     * The arcs (see `arcsOf`) of windows of a length that start at wall clock times of an offset.
     */
    const arcsAt = (times: number[], offset: number, length: number): [number, number][] => {
      const arcs: [number, number][] = [];

      for (const time of times) {
        const start = mod(time - offset, 864e5);
        const end = start + mathMax(length, 1);

        // NOTE: A window of a day or more is on all times of the day.
        if (length >= 864e5) arcs.push([0, 864e5]);
        else if (end > 864e5) arcs.push([start, 864e5], [0, end - 864e5]);
        else arcs.push([start, end]);
      }

      const merged: [number, number][] = [];

      for (const arc of arcs.toSorted((x, y) => x[0] - y[0])) {
        const last = merged.at(-1);

        if (last && arc[0] <= last[1]) last[1] = mathMax(last[1], arc[1]);
        else merged.push(arc);
      }

      return merged;
    };

    /**
     * The clock changes of a zone up to the year 2100, `[epoch, shift]` (the offset before less the
     * one after: positive where the clock goes back), by zone.
     */
    const changes = new Map<string, [number, number][]>();

    const changesOf = (zone: string): [number, number][] => {
      let list = changes.get(zone);

      if (!list) {
        list = [];
        changes.set(zone, list);

        let window = offsetWindow(-8.64e15, zone);

        while (window[1] < 4.1e12) {
          const next = offsetWindow(window[1], zone);

          list.push([window[1], window[2] - next[2]]);
          window = next;
        }
      }

      return list;
    };

    // NOTE: What two zones have (by both), each distinct one with the last epoch it is at (`Infinity`
    // for those of the years after `stationary`, which repeat): the offsets at the same time, and
    // the transitions, `[side, time of the day, offset before, offset after]`.
    const kinds = new Map<string, [offsets: number[][], turns: number[][]]>();

    const kindsOf = (zones: string[]): [offsets: number[][], turns: number[][]] => {
      const id = zones.join(" ");
      const known = kinds.get(id);

      if (known) return known;

      const offsets = new Map<string, number[]>();
      const turns = new Map<string, number[]>();
      const windows = zones.map((zone) => offsetWindow(-8.64e15, zone));

      for (;;) {
        const [one, two] = <[[number, number, number], [number, number, number]]>windows;
        const end = mathMin(one[1], two[1]);
        const last = end < stationary ? end : Infinity;

        offsets.set(`${one[2]} ${two[2]}`, [one[2], two[2], last]);

        if (!(end < stationary + horizon)) break;

        for (const [side, window] of [one, two].entries()) {
          if (window[1] !== end) continue;

          windows[side] = offsetWindow(end, zones[side]!);

          const turn = [side, mod(end, 864e5), window[2], windows[side][2]];

          turns.set(turn.join(" "), [...turn, last]);
        }
      }

      const found: [number[][], number[][]] = [[...offsets.values()], [...turns.values()]];

      // NOTE: Bounded, the pairs of zones are many.
      if (kinds.size > 63) kinds.clear();

      kinds.set(id, found);

      return found;
    };

    /**
     * Whether two rules without an end never meet from `since` on, by their times of the day: not
     * at any offsets their zones have at the same time, and no occurrence at a clock change of its
     * zone. `false` when that isn't known.
     *
     * NOTE: An occurrence whose window is further than the shift from every transition of its zone
     * is wholly on one side of each, so two of them overlap only at offsets both zones have at
     * once.
     */
    const neverMeet = (
      rules: Recurrence[],
      profiles: Profile[],
      zones: string[],
      totals: [number, number],
      since: number
    ): boolean => {
      const times = rules.map((rule, at) =>
        rule.$r.f < 4 && totals[at]! >= 0 ? timesOf(rule, profiles[at]!) : undefined
      );
      const [timesA, timesB] = times;

      if (!timesA || !timesB) return false;

      const [listA, listB] = <Progressions[]>profiles.map(({ shape }) => shape);
      const plain = profiles.every(({ shape }) => isList(shape!) && !shape.rule);
      const unbounded: [number, number] = [-farthest, farthest];
      const [offsets, turns] = kindsOf(zones);

      return (
        offsets.every(
          ([offA, offB, last]) =>
            last! < since ||
            (!Number.isNaN(offA! + offB!) &&
              (!meet(arcsAt(timesA, offA!, totals[0]), arcsAt(timesB, offB!, totals[1])) ||
                (plain &&
                  solve(listA!, listB!, [offA!, offB!], totals, unbounded, unbounded, unbounded) ===
                    null)))
        ) &&
        // NOTE: A window of days (a day added in a time zone isn't 24 hours), or of a day or more, is
        // taken to be at every transition.
        turns.every(([side, time, before, after, last]) => {
          const length = totals[side!]!;
          const by = Math.abs(after! - before!) + 3e5;

          return (
            last! < since ||
            (!rules[side!]!.$a?.[0] &&
              length < 864e5 &&
              times[side!]!.every((wall) =>
                [before!, after!].every((offset) => {
                  const into = mod(wall - offset - time! + by, 864e5);

                  return into > 2 * by && into + mathMax(length, 1) < 864e5;
                })
              ))
          );
        })
      );
    };

    /**
     * The most that a window of `days` calendar days in a zone is longer than the days in time: the
     * clock changes back within it (and a day after it, to be sure), the most of any start.
     */
    const dropOf = (zone: string, days: number): number => {
      const list = changesOf(zone);
      let most = 0;

      for (let i = 0, j = 0, sum = 0; i < list.length; i++) {
        for (; j < list.length && list[j]![0] - list[i]![0] <= (days + 1) * 864e5; j++) {
          sum += mathMax(0, list[j]![1]);
        }

        most = mathMax(most, sum);
        sum -= mathMax(0, list[i]![1]);
      }

      return most;
    };

    // NOTE: The most moments read in short steps, and in one read (a longer one would take too long,
    // or too much memory), shares of the cap.
    const few = () => hooks.cap / 75;

    /**
     * The most moments a rule has in a millisecond: its steps (`rateOf`), a calendar rule its times
     * of each day.
     */
    const mostRate = (shape: Shape, rule: Compiled): number =>
      isList(shape) ? rateOf(shape) : calcOf(rule).times.length / 864e5;

    /**
     * The reads of long ranges of a calculation (`calculate`), only up to the first pair that
     * conflicts. Made by the searches that read windows: the others don't pay for it.
     */
    const readerOf = (
      rules: Recurrence[],
      sets: Shape[],
      ends: number[],
      zones: string[],
      grown: [number, number],
      spans: (side: number, from: number, to: number) => Span[]
    ) => {
      // NOTE: The most moments of a rule in a range: its steps (a calendar rule, its times of each
      // day), from its start (no occurrence is before it, an extra date can be) to its last one.
      const clip = (side: number, [from, to]: Span): Span => {
        const { dates, start } = rules[side]!.$r;

        return dates.length
          ? [from, to]
          : [mathMax(from, start), mathMin(to, <number>ends[side] + 1)];
      };

      const rateAt = (side: number): number => mostRate(sets[side]!, rules[side]!.$r);
      const sizeIn = (side: number, range: Span): number => {
        const [from, to] = clip(side, range);

        return mathMax(0, to - from) * rateAt(side);
      };
      const many = hooks.cap / 4;
      let read = 0;
      // NOTE: Whether a read gave up before the end of its range.
      let stuck = false;

      // NOTE: Two hours before the next moment of a rule from `from` (arithmetic, over the gaps of
      // its filters, the hours for a clock change), `from` for a calendar rule and one with extra
      // dates. The moment is looked for from a day before, the offset of `from` may not be its own.
      const ahead = (side: number, from: number, to: number): number => {
        const shape = sets[side]!;
        const { dates, includeStart } = rules[side]!.$r;

        if (!isList(shape) || dates.length || includeStart) return from;

        const offsetAt = (epoch: number) => offsetWindow(epoch, zones[side]!)[2];
        const offset = offsetAt(from);
        const next = nextOk(shape, offset, from - 864e5, to + 864e5);

        return next < Infinity
          ? mathMax(from, mathMin(next, next + offset - offsetAt(next)) - 72e5)
          : Infinity;
      };

      // NOTE: Where the windows of the other rule that are still to be read can begin to conflict.
      let skip = -Infinity;

      // NOTE: The windows of a range in steps of some hundred moments, until `visit` finds a pair;
      // `false` when more than `few` moments were read.
      const stepped = (
        side: number,
        range: Span,
        visit: (list: Span[]) => [Span, Span] | null | false,
        outer = false
      ): [Span, Span] | null | false => {
        let [from, high] = clip(side, range);

        for (let step = mathMax(1, 256 / rateAt(side)); from < high;) {
          if (read > few()) return false;

          const list = spans(side, from, mathMin(from + step, high));
          const pair = visit(list);

          read += list.length + 1;

          if (pair !== null) return pair;

          from += step;
          if (outer) from = mathMax(from, skip);

          if (!list.length) {
            const next = ahead(side, from, high);

            if (next === from) step *= 2;
            from = next;
          }
        }

        return null;
      };

      // NOTE: The first window of the other rule, read from a window's length before, that conflicts
      // with this one.
      const partner = (window: Span, side: number, [from, to]: Span) => {
        const low = mathMax(from, window[0] - grown[side]! - 36e5);
        const next = ahead(side, low, to);

        if (next > window[1]) {
          skip = next - grown[1 - side]!;

          return null;
        }

        return stepped(side, [next, mathMin(to, window[1] + 1)], (list) => meet([window], list));
      };

      /**
       * The first pair of the windows of rule `one` and of the other that conflict, of long ranges:
       * read step by step up to the pair, not the whole of them. `full` reads them whole: for short
       * ranges, and for the ones the steps don't get through that one read can hold.
       */
      const firstPair = (
        one: number,
        range: Span,
        other: Span,
        full: () => [Span, Span] | null
      ): [Span, Span] | null => {
        const { dates, start } = rules[1 - one]!.$r;

        // NOTE: A window that ends before the other rule starts has no pair.
        // NOTE: A longer window of its own can be past that.
        if (!dates.length && !rules[one]!.$r.lengths)
          range = [mathMax(range[0], start - grown[one]! - 36e5), range[1]];

        const size = sizeIn(one, range) + sizeIn(1 - one, other);

        if (size <= few()) return full();

        read = 0;
        skip = -Infinity;

        const visit = (list: Span[]) => {
          for (const window of list) {
            if (window[0] < skip) continue;

            const found = partner(window, 1 - one, other);

            if (found !== null) return found;
          }

          return null;
        };
        const pair = stepped(one, range, visit, true);

        if (pair !== false) return pair;
        if (size <= many) return full();

        stuck = true;

        return null;
      };

      return { rateAt, firstPair, gaveUp: () => stuck };
    };

    /**
     * The first conflict of two rules by calculation (see `shapeOf`), `null` when it can't (the
     * rules are generated).
     */
    const calculate = (a: Recurrence, b: Recurrence): Conflict | null => {
      hooks.effort = 0;

      const rules = [a, b];
      const profiles = rules.map(profileOf);
      const shapes = profiles.map(({ shape }) => shape);

      if (shapes.includes(null)) return null;

      const sets = <Shape[]>shapes;
      const [[daysA, la], [daysB, lb]] = [a.$a || [0, 0], b.$a || [0, 0]];
      // NOTE: A window's length where the offsets don't change: its days are 24 hours.
      const totals: [number, number] = [daysA * 864e5 + la, daysB * 864e5 + lb];
      // NOTE: The pattern's moments that aren't windows of the rule's length: excluded, or with a
      // length of their own (read with the dates above).
      const skipped = ({ $r }: Recurrence, at: number) => $r.exclude.has(at) || $r.lengths?.has(at);
      const excluded = rules.reduce(
        (total, { $r }) => total + $r.exclude.size + ($r.lengths?.size ?? 0),
        0
      );
      const [arcsA, arcsB] = rules.map((rule, at) => arcsOf(rule, profiles[at]!));

      // NOTE: Rules on different times of the day never meet.
      if (arcsA && arcsB && !meet(arcsA, arcsB)) {
        return { conflict: false, decided: true, at: null, method: "calculated" };
      }

      const ends = rules.map((rule, at) => endOf(rule, profiles[at]!));

      if (ends.includes(false)) return giveUp();

      // NOTE: The windows of a rule's occurrences in a range (its pattern to its last, and its dates).
      const spans = (side: number, from: number, to: number) =>
        spansOf(rules[side]!, sets[side]!, <number>ends[side], from, to);
      const cyclic = (shape: Shape) => !isList(shape) || !!shape.rule;
      const memo = new Map<string, number[]>();
      const zones = rules.map(({ $r }) => $r.zone ?? factory.tz.guess());
      const result: Conflict = { conflict: false, decided: true, at: null, method: "calculated" };
      const found: [number, yugaType.Yuga<Base>][] = [];
      // NOTE: A window of days is longer than its total by the clock changes in it (a day added in a
      // time zone, a 25-hour day, a 32-hour day where the clock went back 8 hours), so the reads that
      // look for it read that further.
      const grown: [number, number] = [
        totals[0] + (daysA ? dropOf(zones[0]!, daysA) : 0),
        totals[1] + (daysB ? dropOf(zones[1]!, daysB) : 0),
      ];
      const reach = mathMax(...grown);

      // NOTE: Windows of over a year are read for too many moments: generated.
      if (mathMax(...totals) > 366 * 864e5) return giveUp();

      const lo = mathMax(a.$r.start, b.$r.start);
      // NOTE: The later one of a pair is at most `reach` after the end of the shorter rule.
      const hi = mathMin(<number>ends[0], <number>ends[1]) + reach;
      const pick = (x: number, y: number): [number, yugaType.Yuga<Base>] => [
        mathMax(x, y),
        x > y ? dateIn(a.$r, x) : dateIn(b.$r, y),
      ];

      // NOTE: Made where windows are read, without a closure: the other searches pay nothing.
      let reader: ReturnType<typeof readerOf> | undefined;

      // NOTE: The extra dates (and the start of `includeStart`) of each rule against the other's,
      // one by one: whether an occurrence of the other is at the date, or in its window, by
      // arithmetic on its wall clocks (`patternIn`).
      for (const side of [0, 1]) {
        const own = side ? b : a;
        const [reachMine, reachTheirs] = side ? [grown[1], grown[0]] : grown;

        for (const date of [
          ...own.$r.dates,
          ...(own.$r.includeStart ? [own.$r.startInstance] : []),
        ]) {
          if (own.$r.exclude.has(date.$e)) continue;

          // NOTE: A window with a length of its own is read to its end.
          const window = spanOf(own, date);
          const mine = own.$r.lengths?.has(date.$e) ? mathMax(0, window[1] - window[0]) : reachMine;
          const range: Span = [date.$e - reachTheirs, date.$e + mine + 1];
          const pair = (reader ||= readerOf(
            rules,
            sets,
            <number[]>ends,
            zones,
            grown,
            spans
          )).firstPair(side, [date.$e, date.$e + 1], range, () =>
            meet([window], spans(1 - side, ...range))
          );

          if (pair) found.push(side ? pick(pair[1][0], date.$e) : pick(date.$e, pair[1][0]));
        }
      }

      // NOTE: Whether a search of a rule without an end covered one cycle, `searched` the epoch it ends.
      let proved = true;
      let searched = Infinity;

      if (lo <= hi) {
        const open = hi === Infinity;
        let stop = open ? lo + horizon : hi + 1;
        // NOTE: A zone with a transition within 400 years of the start.
        // NOTE: A window of an occurrence from before `lo` reaches it, so the transitions of `reach`
        // before count too (the occurrence's wall clock is of the offset it had).
        const moving = zones.some((zone) => offsetWindow(lo - reach, zone)[1] < lo + horizon);

        // NOTE: A rule without an end is searched for one cycle of both (`cycleOf`: at a calendar rule,
        // and after the first transition of a time zone, the wall clocks and the offsets repeat), so
        // no conflict in it is none at all. The progressions alone in a zone without transitions
        // have their conflict by arithmetic, wherever it is.
        if (open && (moving || sets.some(cyclic))) {
          const cycle = sets.reduce((sum, shape, at) => {
            const part = cycleOf(shape, rules[at]!.$r);

            return (sum / gcd(sum, part)) * part;
          }, 1n);

          // NOTE: A cycle longer than 8 of 400 years is searched as far, so a conflict in it is the
          // first, and none in it is not proved (generated).
          const most = 8n * 146097n * 864n * 100000n;

          proved = cycle <= most;
          stop = (moving ? mathMax(lo, stationary) : lo) + Number(proved ? cycle : most);
          searched = stop;
        }

        // NOTE: Rules that can't meet at all, clock changes included, need no transitions read.
        const never =
          open && moving && neverMeet(rules, profiles, zones, totals, lo - reach - margin);
        const searchedWindows = (): ReturnType<typeof windowsOf> =>
          never || (open && !moving && !sets.some(cyclic))
            ? [[], stop]
            : windowsOf(zones, lo - reach, stop, reach);
        let [windows, covered] = searchedWindows();

        // NOTE: A range with too many transitions (a long end in a time zone with a clock change each
        // year) is searched as far as 8 cycles of 400 years (or the transitions found, if they end
        // sooner): a conflict in it is the first, and none in it is not proved (generated).
        if (covered < stop) {
          stop = mathMin(covered, lo + 8 * 146097 * 864e5);
          proved = false;
          searched = stop;
          [windows] = searchedWindows();
        }

        // NOTE: Each window is a few offset lookups.
        hooks.effort += windows.length * 4;

        for (const [start, end, near] of never
          ? []
          : piecesOf(
              windows,
              lo,
              open && !windows.length && !sets.some(cyclic) ? farthest : stop
            )) {
          let at: [number, number, number] | null | false = null;

          if (near) {
            // NOTE: The hours around a clock change: the wall clocks of both are resolved by the
            // transitions arithmetically (`patternIn`), not generated.
            const instants = !(totals[0] || totals[1]) && isList(sets[0]!) && isList(sets[1]!);
            const noDates = !(
              a.$r.dates.length ||
              b.$r.dates.length ||
              a.$r.includeStart ||
              b.$r.includeStart
            );

            // NOTE: Instants whose steps and filters can't meet under any offset of the window (a gap
            // or a repeated hour moves a wall clock to the other offset): no pair, whatever the
            // times in it.
            if (instants && noDates) {
              const listA = <Progressions>sets[0];
              const listB = <Progressions>sets[1];
              const [offsetsA, offsetsB] = zones.map((zone) =>
                offsetsIn(zone, start - 1.728e8, end + 1.728e8)
              );
              const unbounded: [number, number] = [-farthest, farthest];

              if (
                !offsetsA!.some((offA) =>
                  offsetsB!.some((offB) =>
                    listA.some((progA) =>
                      listB.some((progB) => {
                        const shared = sharedOf(
                          [listA, listB],
                          [progA, progB],
                          [offA, offB],
                          [unbounded, unbounded],
                          unbounded,
                          memo
                        );

                        return shared === false || (shared && shared[3].length);
                      })
                    )
                  )
                )
              ) {
                continue;
              }
            }

            const empty = sets.some(
              (shape, side) =>
                shape === true &&
                !wallsOf(rules[side]!.$r, start - reach - 1.728e8, end + 1.728e8).length
            );
            // NOTE: The sparser rule first: without an occurrence in the window there is no pair, and
            // the other is read only where the first's windows are.
            const [one, two] = sets.map(rateOf) as [number, number];
            const sparse = one <= two ? 0 : 1;
            // NOTE: A window of days is longer or shorter than `totals` by the shifts of the clock
            // changes in it (a day added in a time zone), so the reads go `margin` further back.
            const full = () => {
              const early = spans(sparse, start - reach - margin, end);
              const late = early.length
                ? spans(
                    1 - sparse,
                    early[0]![0] - totals[1 - sparse]! - margin,
                    early.reduce((most, [, last]) => mathMax(most, last), -Infinity) + 1
                  )
                : [];

              return meet(early, late);
            };
            // NOTE: A short read is made whole at once.
            const short = () =>
              (end - start + 3 * (reach + margin)) *
                (mostRate(sets[0]!, a.$r) + mostRate(sets[1]!, b.$r)) <=
              few();
            const first = empty
              ? null
              : short()
                ? full()
                : (reader ||= readerOf(rules, sets, <number[]>ends, zones, grown, spans)).firstPair(
                    sparse,
                    [start - reach - margin, end],
                    [start - 2 * reach - 2 * margin, end + reach + margin],
                    full
                  );

            // NOTE: The window of `a` first.
            const pair = first && sparse ? <[Span, Span]>[first[1], first[0]] : first;

            if (pair) at = [mathMax(pair[0][0], pair[1][0]), pair[0][0], pair[1][0]];
          } else {
            // NOTE: Outside the windows of the transitions the offsets are constant, so the start has them
            // (a midpoint of a range to the end of time is one of another era).
            const offsets = zones.map((zone) => offsetWindow(start, zone)[2]) as [number, number];
            let from = start;

            // NOTE: An excluded moment of instants goes on past it.
            for (let tries = 0; tries <= excluded; tries++) {
              const range: [number, number] = [from, mathMin(end, farthest)];
              const ranges: [number, number][] = [
                [a.$r.start, mathMin(<number>ends[0] + 1, farthest)],
                [b.$r.start, mathMin(<number>ends[1] + 1, farthest)],
              ];
              const [listA, listB] = sets;

              if (
                !isList(listA!) ||
                !isList(listB!) ||
                ((listA.rule || listB.rule) && manyDifferences(listA, listB, totals))
              ) {
                at = solveWalls(sets, [a.$r, b.$r], offsets, totals, ranges[0]!, ranges[1]!, range);
              } else if (listA.rule || listB.rule) {
                at = solveFiltered(
                  listA,
                  listB,
                  offsets,
                  totals,
                  ranges[0]!,
                  ranges[1]!,
                  range,
                  memo
                );
              } else {
                at = solve(listA, listB, offsets, totals, ranges[0]!, ranges[1]!, range);

                // NOTE: A long window against a dense rule: too many differences to try one by one,
                // and the two meet at many of them, so the walk of the sparser finds the first soon.
                if (at === false) {
                  at = solveWalls(
                    sets,
                    [a.$r, b.$r],
                    offsets,
                    totals,
                    ranges[0]!,
                    ranges[1]!,
                    range
                  );
                }
              }

              if (at === false) return giveUp();
              if (!at || !(skipped(a, at[1]) || skipped(b, at[2]))) break;

              // NOTE: An excluded pair: the pairs at most `reach` after it are read (the other
              // occurrences of the windows), and the search goes on past them.
              const around: Span = [at[0] - reach, at[0] + reach + 1];
              // NOTE: The windows of the sparser rule are looked up in the other's, `a`'s first.
              reader ||= readerOf(rules, sets, <number[]>ends, zones, grown, spans);
              const one = reader.rateAt(0) <= reader.rateAt(1) ? 0 : 1;
              const earliest = reader.firstPair(one, around, around, () => {
                const pair = meet(spans(0, ...around), spans(1, ...around));

                return pair && one ? [pair[1], pair[0]] : pair;
              });
              const pair = earliest && one ? <[Span, Span]>[earliest[1], earliest[0]] : earliest;

              if (pair) {
                at = [mathMax(pair[0][0], pair[1][0]), pair[0][0], pair[1][0]];

                break;
              }

              from = at[0] + reach + 1;
              at = null;
            }
          }

          if (reader?.gaveUp() || hooks.effort > hooks.cap) return giveUp();

          if (at) {
            found.push(pick(at[1], at[2]));

            break;
          }
        }
      }

      if (reader?.gaveUp() || (!found.length && !proved)) return giveUp();

      if (found.length) {
        const [at, instance] = found.toSorted((x, y) => x[0] - y[0])[0]!;

        if (!proved && at > searched) return giveUp();

        result.conflict = true;
        result.at = <yugaType.Yuga<Id>>instance;
      }

      return result;
    };

    /**
     * Checks if a value is a rule of this factory.
     */
    // oxlint-disable-next-line typescript/no-restricted-types -- a type guard takes any value
    const isOwn = (value: unknown): value is Recurrence => value instanceof Recurrence;

    /**
     * A rule of this factory: a rule of another factory (its options hold the dates, a rule's class
     * is the factory's own) is made again in this one, anything else is as it is.
     */
    const ownRule = (rule: yugaType.AnyRecurrence): Recurrence | yugaType.AnyRecurrence => {
      return typeof rule === "object" && rule && !isOwn(rule) && "$s" in rule
        ? new Recurrence((<Recurrence>rule).options, undefined, (<Recurrence>rule).$s)
        : rule;
    };

    /**
     * The pairs of rules, in the order of the list, that conflict or are undecided (`conflicts` of
     * `yuga.recurrence`): the pairs that can conflict are found first, and only they are
     * calculated.
     *
     * NOTE: A pair that isn't calculated is one whose result is `decided` with no conflict whatever
     * the calculation does: both rules are calculated (not generated), their times of the day
     * (`arcsOf`) don't meet, and they aren't two rules of so few occurrences together that
     * `conflicts` generates them. A sweep along the circle of a day finds the pairs whose times do
     * meet.
     */
    const pairsOf = (rules: readonly yugaType.AnyRecurrence[]): yugaType.RecurrencePair<Id>[] => {
      if (rules.length > listCap) return [];

      const list = <Recurrence[]>Array.from(rules, ownRule);

      const { length } = list;
      const pairs = new Set<number>();
      // NOTE: A pair by the position of the first rule and the second (`first * length + second`).
      const add = (x: number, y: number) => pairs.add(x < y ? x * length + y : y * length + x);
      // NOTE: Rules whose times of the day are known, with them; the others pair with every rule.
      const arcs: [number, number, number][] = [];
      const small: number[] = [];
      // NOTE: A rule without a time zone is read in the other one's, its times depend on the pair.
      const zoned = list.some((rule) => isOwn(rule) && rule.$r && !rule.$k);

      for (const [at, rule] of list.entries()) {
        const known =
          !hooks.force && isOwn(rule) && rule.$r && !(zoned && rule.$k)
            ? arcsOf(rule, profileOf(rule))
            : null;

        if (known) {
          for (const [start, end] of known) arcs.push([start, end, at]);

          if (sizeOf(rule) <= tiny) small.push(at);
        } else {
          for (let other = 0; other < length; other++) if (other !== at) add(at, other);
        }
      }

      // NOTE: The sweep: along the day by the start of the arcs, an arc meets the ones still open (of
      // other rules, the arcs of a rule are apart).
      let open: [number, number, number][] = [];

      for (const arc of arcs.toSorted((x, y) => x[0] - y[0])) {
        open = open.filter(([, end]) => end > arc[0]);

        for (const [, , at] of open) add(at, arc[2]);

        open.push(arc);
      }

      // NOTE: Two rules of so few occurrences together are generated, not calculated.
      for (const x of small) {
        for (const y of small) {
          if (x < y && sizeOf(list[x]!) + sizeOf(list[y]!) <= tiny) add(x, y);
        }
      }

      const found: yugaType.RecurrencePair<Id>[] = [];

      for (const key of [...pairs].toSorted(ascending)) {
        const [a, b] = [list[mathFloor(key / length)]!, list[key % length]!];
        const result = isOwn(a) ? a.conflicts(<yugaType.AnyRecurrence>b) : conflictOf();

        if (result.conflict || !result.decided)
          found.push({
            a: <typeof a & yugaType.Recurrence<Id, "zoned">>a,
            b: <typeof b & yugaType.Recurrence<Id, "zoned">>b,
            ...result,
          });
      }

      return found;
    };

    /**
     * The result of `conflicts` for an argument that isn't a rule, or an invalid rule: undecided.
     */
    const conflictOf = (): Conflict => ({
      conflict: false,
      decided: false,
      at: null,
      method: "generated",
    });

    function conflicts(
      this: Recurrence,
      other: yugaType.AnyRecurrence | readonly yugaType.AnyRecurrence[]
    ): Conflict | Conflict[] {
      // NOTE: A list: each rule's result (`Array.from` also reads the holes of a sparse list, as
      // invalid entries). A list longer than `listCap` (a sparse one of 2^32 - 1 holes) is none.
      if (Array.isArray(other)) {
        if (other.length > listCap) return [];

        return Array.from<yugaType.AnyRecurrence>(other).map((rule) => this.conflicts(rule));
      }

      const peer = ownRule(<yugaType.AnyRecurrence>other);

      if (!this.$r || !isOwn(peer) || !peer.$r) return conflictOf();

      // NOTE: A rule without a time zone is read in the zone of one with, two without compare their
      // clocks, and `at` is then as theirs: a date when both repeat dates.
      const x = this.$k && !peer.$k ? this.$z(peer.timeZoneId) : this;
      const y = peer.$k && !this.$k ? peer.$z(this.timeZoneId) : peer;

      if (!x.$r || !y.$r) return conflictOf();

      const [a, b] = [flat(x), flat(y)];

      // NOTE: Too many skipped occurrences to list, undecided.
      if (!a || !b) return { conflict: false, decided: false, at: null, method: "generated" };

      const result = compare(a, b);

      if (result.at && x.$k && y.$k) {
        result.at = (x.$k === "date" ? y : x).$out(result.at);
      }

      return result;
    }

    // NOTE: The rule with the occurrences its days and intervals skip excluded one by one, which the
    // comparisons read; nothing for more than can be listed.
    function flat(rule: Recurrence): Recurrence | undefined {
      if (!rule.$r.gaps) return rule;

      const skipped = rule.$sk();

      if (skipped.length > 1e6) return;

      const exclude = new Set([...rule.$r.exclude, ...skipped.map((date) => date.$e)]);

      return Object.assign(<Recurrence>Object.create(Object.getPrototypeOf(rule)), rule, {
        $r: { ...rule.$r, exclude, gaps: undefined },
      });
    }

    function compare(a0: Recurrence, b0: Recurrence): Conflict {
      const result: Conflict = { conflict: false, decided: false, at: null, method: "generated" };

      if (!hooks.force && !a0.$r.skipped && !b0.$r.skipped && sizeOf(a0) + sizeOf(b0) > tiny) {
        const calculated = calculate(a0, b0);

        if (calculated) return calculated;
      }

      // NOTE: A rule without a duration has windows of no length (instants), an all-day one a day.
      const sides = [a0, b0].map((rule) => {
        const { maximumOccurrences } = rule.$r;
        const iterator = stream(rule, -Infinity);
        let seen = 0;
        // NOTE: `capped` is a rule that stopped before its end.
        const side = {
          capped: false,
          // NOTE: Whether a search ended at a cap, the extra dates after it don't clear it.
          cut: false,
          at: undefined as yugaType.Yuga<Base> | undefined,
          end: 0,
          next() {
            clearCut();

            const { done, value } = iterator.next();

            hooks.work++;
            side.cut ||= readCut();

            if (done || ++seen > maximumOccurrences) {
              // NOTE: Or a search that ended at `maximumIterations` or `maximumCandidates` (of a rule with
              // a `count`, the one that ended its occurrences).
              side.capped =
                !done ||
                endless(rule) ||
                (rule.$r.count ?? 0) > maximumOccurrences ||
                (rule.$r.maximumIterations >= 0 &&
                  (rule.$r.count === null ? side.cut : rule.$capped()));
              side.at = undefined;
            } else {
              side.at = value;
              side.end = spanOf(rule, value)[1];
            }
          },
        };

        side.next();

        return side;
      });
      const [a, b] = sides as [(typeof sides)[0], (typeof sides)[0]];

      while (a.at && b.at) {
        if ((a.at.$e < b.end && b.at.$e < a.end) || a.at.$e === b.at.$e) {
          result.conflict = result.decided = true;
          result.at = <yugaType.Yuga<Id>>(a.at.$e > b.at.$e ? a.at : b.at);

          return result;
        }

        // NOTE: The one that ends first can't meet a later one of the other (at a tie, the longer
        // window, an instant at its end meets the next ones).
        (a.end < b.end || (a.end === b.end && a.at.$e < b.at.$e) ? a : b).next();
      }

      result.decided = !a.capped && !b.capped;

      return result;
    }

    Object.assign(engine.$p, { conflicts });
    Object.assign(factory.recurrence, { conflicts: pairsOf });
  },
});
