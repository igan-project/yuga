import { type yuga } from "yugajs";
import parent from "./ps.js";

export default <yuga.WordsPack>{
  ...parent,
  kind: "words",
  tag: "ps-PK",
  serves: undefined,
  formats: {
    LT: "h:mm A",
    LTS: "h:mm:ss A",
    L: "YYYY/M/D",
    LL: "YYYY MMMM D",
    LLL: "YYYY MMMM D په h:mm A",
    LLLL: "dddd د YYYY د MMMM D په h:mm A",
  },
};
