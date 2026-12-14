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

const { process } = <
  {
    process?: {
      versions?: { node?: string };
      getBuiltinModule?(id: "node:util"): { inspect: Inspect };
    };
  }
>(<unknown>globalThis);

/**
 * Node.js's `util.inspect` (what `console.log` prints), typed here since the project doesn't load
 * Node.js's types. `null` in a browser, so the tests that read it run in Node.js only
 * (`describe.runIf(inspect)`). In a Node.js without `process.getBuiltinModule` (before 20.16 and
 * 22.3) they fail rather than skip.
 */
export const inspect: Inspect | null = process?.versions?.node
  ? (process.getBuiltinModule?.("node:util").inspect ??
    (() => {
      throw new Error("util.inspect needs process.getBuiltinModule (Node.js 20.16 or 22.3)");
    }))
  : null;
