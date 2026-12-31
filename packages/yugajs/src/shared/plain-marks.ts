// NOTE: What the plain addon puts on the instance it keeps a plain value in, for the addons whose
// methods the value has. Types only: the logic is the plain addon's, an app without it has only
// these calls.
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
   * A plain date's only.
   */
  $date?: PlainDateMarks | undefined;
}

export interface PlainDateMarks {
  template(of: typeof templateFor, locale: yuga.Locale, token: string): string;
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
