import { type yuga } from "yugajs";
import base from "./ar-JO.js";

export default <yuga.WordsPack>{
  ...base,
  tag: "ar-LB",
  serves: undefined,
  formats: {
    LT: "h:mm A",
    LTS: "h:mm:ss A",
    L: "D‏/M‏/YYYY",
    LL: "D MMMM YYYY",
    LLL: "D MMMM YYYY في h:mm A",
    LLLL: "dddd، D MMMM YYYY في h:mm A",
  },
  weekdaysShort: ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"],
};
