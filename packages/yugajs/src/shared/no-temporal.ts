/**
 * Says, in development, why a value that needs `Temporal` is invalid when there is none: the
 * library doesn't throw for it there, so the missing polyfill would pass unnoticed.
 */
export const warnWithoutTemporal = (what: string): void => {
  try {
    if (
      // @ts-expect-error `noPropertyAccessFromIndexSignature` asks for one.
      process.env.NODE_ENV !== "production" &&
      typeof Temporal === "undefined"
    ) {
      // NOTE: Not `console.warn(`, the built code has no logging call of its own.
      const { warn } = console;

      warn(`yugajs: ${what} needs Temporal, load a polyfill such as temporal-polyfill/global.`);
    }
  } catch {}
};
