import { type yuga } from "yugajs";
import { periods } from "../../addons/locales/periods.js";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "ps",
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
