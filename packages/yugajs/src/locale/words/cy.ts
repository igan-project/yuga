import { type yuga } from "yugajs";
import { periods } from "../../addons/locales/periods.js";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "cy",
  meridiem: periods("AM|PM"),
  relativeWords: {
    year: {
      past: { one: "blwyddyn yn ôl", two: "{0} flynedd yn ôl", other: "{0} o flynyddoedd yn ôl" },
      future: {
        zero: "ymhen {0} o flynyddoedd",
        one: "ymhen blwyddyn",
        two: "ymhen {0} flynedd",
        few: "ymhen {0} blynedd",
        many: "ymhen {0} blynedd",
        other: "ymhen {0} mlynedd",
      },
      plain: {
        one: "{0} flwyddyn",
        two: "{0} flynedd",
        few: "{0} blynedd",
        many: "{0} blynedd",
        other: "{0} mlynedd",
      },
    },
  },
};
