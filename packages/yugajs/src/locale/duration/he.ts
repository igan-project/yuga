import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "he",
  duration: build({
    l: {
      y: { other: "{0} שנים", one: "{0} שנה", two: "{0} שנים" },
      d: { other: "{0} ימים", one: "{0} יום", two: "יומיים" },
      L: [", ", ", ", ", ", " ו-"],
      h: { one: "{0} שעה", two: "שעתיים", other: "{0} שעות" },
      S: { one: "{0} אלפית שנייה", other: "{0} אלפיות שנייה" },
      m: { one: "{0} דקה", two: "שתי דקות", other: "{0} דקות" },
      M: { one: "{0} חודש", two: "חודשיים", other: "{0} חודשים" },
      s: { one: "{0} שניה", two: "שתי שניות", other: "{0} שניות" },
      w: { one: "{0} שבוע", two: "שבועיים", other: "{0} שבועות" },
    },
    s: {
      y: { other: "{0} שנים", one: "{0} שנה", two: "{0} שנים" },
      L: [", ", ", ", ", ", ", "],
      d: { one: "{0} יום", two: "יומיים", other: "{0} ימ׳" },
      M: "{0} ח׳",
      w: { one: "{0} שבוע", two: "שבועיים", other: "{0} שבועות" },
      h: { one: "{0} שעה", two: "שעתיים", other: "{0} שע׳" },
      m: "{0} דק׳",
      s: "{0} שנ׳",
    },
    n: {
      w: "{0} ש′",
      d: "{0} י׳",
      h: "{0} שע׳",
      L: [" ", " ", " ", " "],
      m: "{0} דק׳",
      M: "{0} ח׳",
      s: "{0} שנ׳",
      y: "{0} ש′",
    },
  }),
};
