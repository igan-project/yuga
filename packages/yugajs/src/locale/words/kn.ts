import { type yuga } from "yugajs";
import { periods } from "../../addons/locales/periods.js";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "kn",
  formats: {
    LT: "hh:mm A",
    LTS: "hh:mm:ss A",
    L: "D/M/YYYY",
    LL: "MMMM D, YYYY",
    LLL: "MMMM D, YYYY ರಂದು hh:mm A ಸಮಯಕ್ಕೆ",
    LLLL: "dddd, MMMM D, YYYY ರಂದು hh:mm A ಸಮಯಕ್ಕೆ",
  },
  meridiem: periods("AM|PM"),
  $monthsShort: undefined,
  relativeWords: {
    hour: {
      past: { one: "{0} ಗಂಟೆ ಹಿಂದೆ", other: "{0} ಗಂಟೆಗಳ ಹಿಂದೆ" },
      future: { one: "{0} ಗಂಟೆಯಲ್ಲಿ", other: "{0} ಗಂಟೆಗಳಲ್ಲಿ" },
      plain: { one: "{0} ಗಂಟೆ", other: "{0} ಗಂಟೆಗಳು" },
    },
    year: {
      past: { one: "{0} ವರ್ಷದ ಹಿಂದೆ", other: "{0} ವರ್ಷಗಳ ಹಿಂದೆ" },
      future: { one: "{0} ವರ್ಷದಲ್ಲಿ", other: "{0} ವರ್ಷಗಳಲ್ಲಿ" },
      plain: { one: "{0} ವರ್ಷ", other: "{0} ವರ್ಷಗಳು" },
    },
  },
};
