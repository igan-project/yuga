import { type yuga } from "yugajs";
import parent from "./ar.js";

export default <yuga.WordsPack>{
  ...parent,
  kind: "words",
  tag: "ar-MA",
  serves: undefined,
  formats: {
    LT: "HH:mm",
    LTS: "HH:mm:ss",
    L: "D‏/M‏/YYYY",
    LL: "D MMMM YYYY",
    LLL: "D MMMM YYYY في HH:mm",
    LLLL: "dddd، D MMMM YYYY في HH:mm",
  },
  weekdaysShort: ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"],
};
