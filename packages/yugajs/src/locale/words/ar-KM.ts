import { type yuga } from "yugajs";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "ar-KM",
  formats: {
    LLL: "D MMMM YYYY [في] HH:mm",
    LLLL: "dddd، D MMMM YYYY [في] HH:mm",
    lll: "D MMM YYYY [في] HH:mm",
    llll: "ddd، D MMM YYYY [في] HH:mm",
    LT: "HH:mm",
    LTS: "HH:mm:ss",
    L: "D‏/M‏/YYYY",
    LL: "D MMMM YYYY",
  },
  weekdaysShort: ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"],
};
