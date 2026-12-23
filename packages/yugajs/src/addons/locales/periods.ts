/**
 * The day periods of a word pack, as the `meridiem` of a locale: AM and PM separated by a bar (`"a.
 * m.|p. m."`), upper case for `A` and lower case for `a`.
 */
export const periods =
  (text: string) =>
  (hour: number, _minute: number, isLowercase: boolean): string => {
    const period = text.split("|")[hour < 12 ? 0 : 1]!;

    return isLowercase ? period.toLowerCase() : period.toUpperCase();
  };
