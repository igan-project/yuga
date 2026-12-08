import { type yuga as yugaType, yuga } from "yugajs";

declare module "yugajs" {
  export namespace yuga {
    interface ExpandableParsable {
      /**
       * Epoch milliseconds as a BigInt (`yuga(1715767200000n)`), out of range is invalid.
       *
       * Available with `yugajs/extension/big-int-support`.
       */
      bigInt: bigint;
    }
  }
}

/**
 * Adds BigInt epoch milliseconds as parsables, Day.js's `bigIntSupport` plugin. Without it a BigInt
 * is invalid. `yuga.unix(1715767200n)` works without it.
 */
export const bigIntSupport: yugaType.Extension<undefined> = () => {
  yuga.$.handlers.set(BigInt, {
    // NOTE: Read as the number it is (out of range is invalid).
    parse: ({ parsable }, timeZone) => yuga.$.parse({ parsable: Number(parsable) }, timeZone),
  });
};
