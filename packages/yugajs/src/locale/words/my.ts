import { type yuga } from "yugajs";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "my",
  formats: {
    LT: "H:mm",
    LTS: "H:mm:ss",
    L: "D/M/YYYY",
    LL: "YYYY MMMM D",
    LLL: "YYYY MMMM D H:mm",
    LLLL: "YYYY MMMM D dddd H:mm",
  },
};
