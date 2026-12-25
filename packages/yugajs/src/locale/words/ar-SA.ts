import { type yuga } from "yugajs";
import base from "./ar.js";

export default <yuga.WordsPack>{
  ...base,
  tag: "ar-SA",
  relativeWords: {
    ...base.relativeWords,
    second: {
      past: {
        one: "قبل ثانية واحدة",
        two: "قبل ثانيتين",
        few: "قبل {0} ثوانِ",
        other: "قبل {0} ثانية",
      },
      future: {
        one: "خلال ثانية واحدة",
        two: "خلال ثانيتين",
        few: "خلال {0} ثوانٍ",
        other: "خلال {0} ثانية",
      },
      plain: { one: "ثانية", two: "ثانيتان", few: "{0} ثوانٍ", other: "{0} ثانية" },
    },
  },
};
