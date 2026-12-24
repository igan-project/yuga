import { type yuga } from "yugajs";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "mk",
  formats: {
    L: "D.M.YYYY г.",
    LL: "D MMMM YYYY г.",
    LLL: "D MMMM YYYY г., во HH:mm",
    LLLL: "dddd, D MMMM YYYY г., во HH:mm",
    l: "D.M.YYYY г.",
    ll: "D MMM YYYY г.",
    lll: "D MMM YYYY г., во HH:mm",
    llll: "ddd, D MMM YYYY г., во HH:mm",
  },
};
