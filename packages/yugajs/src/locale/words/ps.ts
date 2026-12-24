import { type yuga } from "yugajs";
import { periods } from "../../addons/locales/periods.js";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "ps",
  formats: {
    LT: "H:mm",
    LTS: "H:mm:ss",
    L: "YYYY/M/D",
    LL: "YYYY MMMM D",
    LLL: "YYYY MMMM D په H:mm",
    LLLL: "dddd د YYYY د MMMM D په H:mm",
  },
  meridiem: periods("غ.م.|غ.و."),
  relativeWords: {
    second: {
      past: { one: "{0} ثانيه مخکې", other: "{0} ثانيې مخکې" },
      future: { one: "په {0} ثانيه کې", other: "په {0} ثانيو کې" },
      plain: { one: "{0} ثانیه", other: "{0} ثانیې" },
    },
    hour: {
      past: { one: "{0} ساعت مخکې", other: "{0} ساعتونه مخکې" },
      future: { one: "په {0} ساعت کې", other: "په {0} ساعتو کې" },
      plain: { one: "{0} ساعت", other: "{0} h" },
    },
    week: {
      past: "{0} اونۍ مخکې",
      future: { one: "په {0} اونۍ کې", other: "په {0} اونيو کې" },
      plain: "{0} اونۍ",
    },
  },
};
