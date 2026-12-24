import { type yuga } from "yugajs";
import base from "./bg.js";

export default <yuga.WordsPack>{
  ...base,
  tag: "ur",
  serves: undefined,
  formats: {
    LT: "h:mm A",
    LTS: "h:mm:ss A",
    L: "D/M/YYYY",
    LL: "D MMMM، YYYY",
    LLL: "D MMMM، YYYY کو h:mm A",
    LLLL: "dddd، D MMMM، YYYY کو h:mm A",
  },
};
