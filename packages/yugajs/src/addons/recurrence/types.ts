import type { yuga as yugaType } from "yugajs";
import type { Calendar } from "./calendar.js";

// NOTE: What `recurrence` shares with `recurrence-conflicts` (`yuga.recurrence.$e`), types only.

type Id = "recurrence" | "zoneNames" | "bounds" | "format" | "locales" | "setters" | "plain";

/**
 * A rule ready to expand: the normalized options with the defaults RFC 5545 takes from the start,
 * as numbers.
 */
export type Compiled = {
  f: number;
  interval: number;
  zone: string | undefined;
  locale: string;
  start: number;
  until: number;
  count: number | null;
  // NOTE: The start's year, month, day (since the Unix Epoch), the first day of its week and its
  // period in a frequency faster than daily (hours, minutes or seconds since the Unix Epoch).
  year: number;
  month: number;
  day: number;
  week: number;
  period: number;
  weekStart: number;
  byMonth: readonly number[] | null;
  byWeekNumber: readonly number[] | null;
  byYearDay: readonly number[] | null;
  byMonthDay: readonly number[] | null;
  // NOTE: `calendar`: the calendar of the date parts (see `calendar.ts`), the months of `byMonth` as
  // `[number, leap]` (the start's by default), `skip` (0 omit, -1 backward, 1 forward), the
  // start's year and ordinal month in it, and what the expansion read so far (the days a year
  // expands to, the last month `monthAt` found).
  cal?: Calendar;
  calMonths?: [number, boolean][] | null;
  skip: number;
  calYear: number;
  calMonth: number;
  images?: Map<string, [number[], Set<number>]>;
  cursor?: [number, number, number];
  // NOTE: `byDay`, the weekdays (0 is Sunday) and the nth ones (`[weekday, n]`).
  weekdays: number[] | undefined;
  ordinals: number[][] | undefined;
  skips: number[];
  /**
   * The periods after which a Gregorian rule's pattern repeats (400 years), `Infinity` in a
   * calendar.
   */
  cycle: number;
  /**
   * The periods of a day of an hourly or faster rule that pass its time parts, read when first
   * needed.
   */
  fit?: number[];
  /**
   * Whether a period of the rule can land on a time of day that passes its time parts, read when
   * first needed.
   */
  reach?: boolean;
  byHour: readonly number[] | null;
  byMinute: readonly number[] | null;
  bySecond: readonly number[] | null;
  byPosition: readonly number[] | null;
  // NOTE: The times of a day `[h, m, s]`, `-1` where the period sets it (the hour of an hourly
  // rule).
  times: number[][];
  includeStart: boolean;
  allDay: boolean;
  maximumIterations: number;
  maximumCandidates: number;
  maximumOccurrences: number;
  startInstance: yugaType.Yuga<Id>;
  // NOTE: Whether a zone skips the start of a rule read in it.
  skipped: boolean;
  dates: readonly yugaType.Yuga<Id>[];
  exclude: Set<number>;
  // NOTE: The spans of moments the days and intervals of `exclude` skip.
  gaps: [from: number, to: number][] | undefined;
  // NOTE: With overrides only: the one that puts an occurrence at each start (`targets`), the
  // moments of their dates and starts the pattern makes (`made`), and the lengths (days and
  // milliseconds) of the occurrences with their own. `dates` and `exclude` above are then those of
  // the occurrences.
  targets?: Map<number, yugaType.RecurrenceRuleOverride<Id>> | undefined;
  made?: Set<number> | undefined;
  lengths?: Map<number, [number, number]> | undefined;
};

/**
 * A rule with what the engine keeps on it (the rules of `recurrence`, see its `Recurrence` class).
 */
export type Rule = yugaType.RecurrenceMembers<Id> & {
  readonly options: yugaType.RecurrenceRule<Id>;
  // NOTE: `options` as the engine reads them, in instances (UTC ones in a plain rule).
  readonly $i: Omit<yugaType.RecurrenceRule<Id>, "exclude">;
  $u: [number, number] | null;
  $a: [number, number] | null;
  $r: Compiled;
  // NOTE: Whether the expansion of a rule with a `count` ended at a safety cap.
  $capped(): boolean;
  $s: boolean;
  // NOTE: The end of the window of an occurrence (excluded).
  $f(instance: yugaType.Yuga<Id>): number;
};

/**
 * What `conflicts` derives from a compiled rule once, and reuses in each call: the sorted times of
 * its day (a calendar rule's wall clocks), the tables of its matching days by type of year
 * (`dayMatch`), and the cursor of the last year read.
 */
export type Calc = {
  times: number[];
  years: Map<number, Uint8Array>;
  from: number;
  to: number;
  table: Uint8Array;
};

export type Progression = [base: number, step: number];

/**
 * The progressions of an hourly or faster rule with a day or an hour part: `rule` is the filter
 * (the days that `matches`, and the hours, minutes and seconds the parts set) its moments pass.
 */
export type Progressions = Progression[] & { rule?: Compiled; slots?: [number, number][] };

/**
 * How a rule's moments are read: progressions (`[base, step]`, see `progressions`), `true` for a
 * calendar rule, whose days `wallsOf` walks, or `"periods"` for a rule with `BYSETPOS`, whose
 * periods `picksIn` walks (a pick depends on the instances of its period, so on the time zone).
 */
export type Shape = Progressions | true | "periods";

/**
 * What `conflicts` reads from a rule once, and reuses in every pair: how it is calculated (`shape`,
 * `null` for a rule that is generated), whether none of its moments pass its filters (`nothing`),
 * the epoch of its last occurrence (`end`, once found, see `endOf`) and the times of its day
 * (`arcs`, see `arcsOf`).
 */
export type Profile = {
  shape: Shape | null;
  nothing: boolean;
  end: number | false | undefined;
  arcs: [number, number][] | null | undefined;
};

/**
 * The engine's internals as a tuple (positional, so the names cost nothing in the bundle): the rule
 * class, `stream`, `endless`, `dateIn`, the cap flag (read it, clear it), and the calculation
 * (`lastOf` and what it reads) that `contains` and `recurrenceConflicts` share.
 */
export type Engine<R extends Rule = Rule> = [
  rule: new (
    input: string | yugaType.RecurrenceOptions,
    start?: yugaType.Parsable<Id>,
    strict?: boolean
  ) => R,
  stream: (rule: R, from: number) => Generator<yugaType.Yuga<Id>, void>,
  endless: (rule: R) => boolean,
  dateIn: (rule: Compiled, epoch: number) => yugaType.Yuga<Id>,
  readCut: () => boolean,
  clearCut: () => void,
  calculation: Calculation<R>,
];

/**
 * What the calculation shares (see `Engine`): its work counter and test hooks, and the functions
 * `recurrenceConflicts` reads on top of `contains`.
 */
type Calculation<R extends Rule> = [
  hooks: { force: boolean; work: number; cap: number; effort: number },
  endOf: (rule: R, profile: Profile) => number | false,
  profileOf: (rule: R) => Profile,
  dayOk: (rule: Compiled, day: number) => boolean,
  patternIn: (rule: R, shape: Shape, from: number, to: number) => number[],
  nextOk: (list: Progressions, offset: number, low: number, high: number) => number,
  calendarIn: (shape: Shape, rule: Compiled, offset: number, from: number, to: number) => number[],
  calcOf: (rule: Compiled) => Calc,
  windowsOf: (zones: string[], from: number, to: number, reach: number) => [number[][], number],
  piecesOf: (windows: number[][], from: number, to: number) => [number, number, boolean][],
  wallsOf: (rule: Compiled, from: number, to: number) => number[],
  cycleOf: (shape: Shape, rule: Compiled) => bigint,
  gcd: (a: bigint, b: bigint) => bigint,
  isList: (shape: Shape) => shape is Progressions,
  ascending: (a: number, b: number) => number,
  mod: (value: number, divisor: number) => number,
];
