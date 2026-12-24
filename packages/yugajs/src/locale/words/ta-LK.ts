import { type yuga } from "yugajs";
import parent from "./ta.js";

export default <yuga.WordsPack>{
  ...parent,
  kind: "words",
  tag: "ta-LK",
  serves: undefined,
  formats: {
    LT: "HH:mm",
    LTS: "HH:mm:ss",
    L: "D/M/YYYY",
    LL: "D MMMM, YYYY",
    LLL: "D MMMM, YYYY அன்று HH:mm",
    LLLL: "dddd, D MMMM, YYYY அன்று HH:mm",
  },
};
