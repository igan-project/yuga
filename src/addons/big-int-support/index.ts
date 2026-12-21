import { defineAddon, type Addon } from "yugajs";

declare module "yugajs" {
  export namespace yuga {
    export interface ExpandableParsable {
      /**
       * Epoch milliseconds as a BigInt (`yuga(1715767200000n)`), out of range is invalid.
       *
       * Available with `yugajs/addons/big-int-support`.
       */
      bigInt: bigint;
    }
  }
}

/**
 * Adds BigInt epoch milliseconds as parsables, Day.js's `bigIntSupport` plugin. Without it a BigInt
 * is invalid. `yuga.unix(1715767200n)` works without it.
 */
export const bigIntSupport: Addon<undefined> = defineAddon<undefined>((_, __, { $ }) => {
  $.handlers.set(BigInt, {
    // NOTE: Read as the number it is (out of range is invalid).
    parse: ({ parsable }, timeZone) => $.parse({ parsable: Number(parsable) }, timeZone),
  });
});
