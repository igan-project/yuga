import { type yuga } from "yugajs";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "pl",
  formats: {
    LT: "HH:mm",
    LTS: "HH:mm:ss",
    L: "D.MM.YYYY",
    LL: "D MMMM YYYY",
    LLL: "D MMMM YYYY HH:mm",
    LLLL: "dddd, D MMMM YYYY HH:mm",
  },
  relativeWords: {
    day: {
      past: { one: "{0} dzień temu", other: "{0} dni temu" },
      future: { one: "za {0} dzień", other: "za {0} dni" },
      plain: { one: "{0} dzień", other: "{0} dni" },
    },
  },
};
