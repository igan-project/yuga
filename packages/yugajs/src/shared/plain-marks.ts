// NOTE: What the plain addon puts on the instance it keeps a plain value in, for the addons whose
// methods the value has, and the code of the plain addon that only runs with one of them: each
// `set` is called by `plain`'s module and each `get` by the other addon's alone, so a bundler drops
// the code from an app without that addon (as `plain-interval.ts`). `plain` never reads them.
import type { yuga } from "yugajs";
import type { RelativeTimeNumeric, RelativeTimeThreshold, unitWords } from "./relative-words.js";
import type { dayWord, intlNameOf, rtfOf } from "./rtf.js";
import type { intlTag } from "../addons/locales/intl-name.js";
import type { templateFor } from "./localized-format.js";

export interface PlainMarks {
  /**
   * The template with the tokens the value has no answer to written as they are.
   */
  $write?: ((template: string) => string) | undefined;
  /**
   * Whether it's a plain date.
   */
  $date?: boolean | undefined;
}

/**
 * The localized formats of a plain date.
 */
export type PlainTemplate = (of: typeof templateFor, locale: yuga.Locale, token: string) => string;

/**
 * The relative time of a plain date.
 */
export interface PlainRelative {
  /**
   * The words of the days next to each other, nothing further apart.
   */
  words(
    days: number,
    locale: yuga.Locale,
    withoutSuffix: boolean | undefined,
    numeric: RelativeTimeNumeric | undefined,
    helpers: [typeof unitWords, typeof rtfOf, typeof intlNameOf, typeof intlTag, typeof dayWord]
  ): string | undefined;
  steps(thresholds: readonly RelativeTimeThreshold[]): readonly RelativeTimeThreshold[];
}

let template: PlainTemplate | undefined;

export const setPlainTemplate = (of: PlainTemplate): void => {
  template = of;
};

export const getPlainTemplate = (): PlainTemplate | undefined => template;

let relative: PlainRelative | undefined;

export const setPlainRelative = (of: PlainRelative): void => {
  relative = of;
};

export const getPlainRelative = (): PlainRelative | undefined => relative;
