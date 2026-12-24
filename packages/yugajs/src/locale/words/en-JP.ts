import { type yuga } from "yugajs";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "en-JP",
  formats: {
    LT: "H:mm",
    LTS: "H:mm:ss",
    L: "YYYY/MM/DD",
    LLL: "MMMM D, YYYY [at] H:mm",
    LLLL: "dddd, MMMM D, YYYY [at] H:mm",
    l: "YYYY/M/D",
    lll: "MMM D, YYYY [at] H:mm",
    llll: "ddd, MMM D, YYYY [at] H:mm",
  },
};
