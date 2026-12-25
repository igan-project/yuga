import { type yuga } from "yugajs";
import { periods } from "../../addons/locales/periods.js";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "he",
  meridiem: periods("AM|PM"),
  relativeWords: {
    day: {
      past: { one: "לפני יום אחד ({0})", two: "לפני יומיים ({0})", other: "לפני {0} ימים" },
      future: { one: "בעוד יום ({0})", two: "בעוד יומיים ({0})", other: "בעוד {0} ימים" },
      plain: { one: "{0} יום", two: "יומיים", other: "{0} ימים" },
    },
    year: {
      past: { one: "לפני שנה", two: "לפני שנתיים", other: "לפני {0} שנים" },
      future: { one: "בעוד שנה", two: "בעוד שנתיים", other: "בעוד {0} שנים" },
      plain: { one: "{0} שנה", other: "{0} שנים" },
      named: { "0": "השנה", "1": "השנה הבאה", "-1": "השנה שעברה" },
    },
    second: {
      past: { one: "לפני שנייה", two: "לפני שתי שניות", other: "לפני {0} שניות" },
      future: { one: "בעוד שנייה ({0})", two: "בעוד שתי שניות", other: "בעוד {0} שניות" },
      plain: { one: "{0} שניה", two: "שתי שניות", other: "{0} שניות" },
      named: { "0": "עכשיו" },
    },
    minute: {
      past: { one: "לפני דקה ({0})", other: "לפני {0} דקות" },
      future: { one: "בעוד דקה ({0})", other: "בעוד {0} דקות" },
      plain: { one: "{0} דקה", two: "שתי דקות", other: "{0} דקות" },
      named: { "0": "בדקה זו" },
    },
    hour: {
      past: { one: "לפני שעה ({0})", two: "לפני שעתיים ({0})", other: "לפני {0} שעות" },
      future: { one: "בעוד שעה ({0})", two: "בעוד שעתיים ({0})", other: "בעוד {0} שעות" },
      plain: { one: "{0} שעה", two: "שעתיים", other: "{0} שעות" },
      named: { "0": "בשעה זו" },
    },
    week: {
      past: { one: "לפני שבוע ({0})", two: "לפני שבועיים ({0})", other: "לפני {0} שבועות" },
      future: { one: "בעוד שבוע ({0})", two: "בעוד שבועיים ({0})", other: "בעוד {0} שבועות" },
      plain: { one: "{0} שבוע", two: "שבועיים", other: "{0} שבועות" },
      named: { "0": "השבוע", "1": "השבוע הבא", "-1": "השבוע שעבר" },
    },
    month: {
      past: { one: "לפני חודש ({0})", two: "לפני חודשיים ({0})", other: "לפני {0} חודשים" },
      future: { one: "בעוד חודש ({0})", two: "בעוד חודשיים ({0})", other: "בעוד {0} חודשים" },
      plain: { one: "{0} חודש", two: "חודשיים", other: "{0} חודשים" },
      named: { "0": "החודש", "1": "החודש הבא", "-1": "החודש שעבר" },
    },
  },
};
