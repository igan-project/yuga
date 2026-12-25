import { type yuga } from "yugajs";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "sv-AX",
  formats: {
    L: "D.M.YYYY",
    l: "D.M.YYYY",
    LT: "HH:mm",
    LTS: "HH:mm:ss",
    LL: "D MMMM YYYY",
    LLL: "D MMMM YYYY[ kl. ]HH:mm",
    LLLL: "dddd D MMMM YYYY[ kl. ]HH:mm",
  },
  relativeWords: { year: { named: { "0": "i år", "1": "nästa år", "-1": "förra året" } } },
};
