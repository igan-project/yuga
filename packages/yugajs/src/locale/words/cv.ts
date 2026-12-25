import { type yuga } from "yugajs";
import { periods } from "../../addons/locales/periods.js";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "cv",
  meridiem: periods("к. у.|к. х."),
  relativeWords: {
    second: {
      past: "{0} ҫеккунт каялла",
      future: "{0} ҫеккунтран",
      plain: { zero: "{0} ҫ", one: "{0} ҫ", other: "{0} ҫеккунт" },
      named: { "0": "халь" },
      plurals: "ar",
    },
    minute: {
      past: "{0} минут каялла",
      future: "{0} минутран",
      plain: { zero: "{0} мин", one: "{0} мин", other: "{0} минут" },
      named: { "0": "ку минутра" },
      plurals: "ar",
    },
    hour: {
      past: "{0} сехет каялла",
      future: "{0} сехетрен",
      plain: "{0} сех",
      named: { "0": "ку сехетре" },
      plurals: "ar",
    },
    day: { past: "{0} кун каялла", future: "{0} кунтан", plain: "{0} кун" },
    week: {
      past: "{0} эрне каялла",
      future: "{0} эрнерен",
      plain: "{0} эрне",
      named: { "0": "ку эрнере", "1": "ҫитес эрнере", "-1": "иртнӗ эрнере" },
      plurals: "ar",
    },
    month: { past: "{0} уйӑх каялла", future: "{0} уйӑхран", plain: "{0} уйӑх" },
    year: {
      past: "{0} ҫул каялла",
      future: "{0} ҫултан",
      plain: "{0} ҫул",
      named: { "0": "кӑҫал", "1": "ҫитес ҫулта", "-1": "пӗлтӗр" },
      plurals: "ar",
    },
  },
};
