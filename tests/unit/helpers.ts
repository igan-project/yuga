import { yuga } from "@/index.js";

/**
 * Wall-clock values in a time zone other than the system's.
 */
export const zoned = (wall: string, zone: string): yuga.Yuga =>
  yuga(Temporal.PlainDateTime.from(wall).toZonedDateTime(zone));

/**
 * The `Temporal` cache of an instance, `undefined` until it's built.
 */
export const temporalCache = (instance: yuga.Yuga): unknown =>
  (instance as unknown as { $d: unknown }).$d;

type Inspect = (value: unknown) => string;

/**
 * Node.js's `util.inspect` (what `console.log` prints), typed here since the project doesn't load
 * Node.js's types. `null` in a browser, which has no `process.getBuiltinModule`, so the tests that
 * read it run in Node.js only (`describe.runIf(inspect)`).
 */
export const inspect: Inspect | null =
  (<{ process?: { getBuiltinModule?(id: "node:util"): { inspect: Inspect } } }>(
    (<unknown>globalThis)
  )).process?.getBuiltinModule?.("node:util").inspect ?? null;
