import { type yuga } from "yugajs";
import parent from "./en-001.js";

export default <yuga.WordsPack>{
  ...parent,
  kind: "words",
  tag: "en-GS",
  serves: undefined,
  formats: {
    LT: "HH:mm",
    LTS: "HH:mm:ss",
    LLL: "D MMMM YYYY [at] HH:mm",
    LLLL: "dddd, D MMMM YYYY [at] HH:mm",
    lll: "D MMM YYYY [at] HH:mm",
    llll: "ddd, D MMM YYYY [at] HH:mm",
  },
};
