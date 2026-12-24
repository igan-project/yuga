import { type yuga } from "yugajs";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "ar-IL",
  formats: {
    LLL: "D MMMM YYYY [في] H:mm",
    LLLL: "dddd، D MMMM YYYY [في] H:mm",
    lll: "D MMM YYYY [في] H:mm",
    llll: "ddd، D MMM YYYY [في] H:mm",
    LT: "H:mm",
    LTS: "H:mm:ss",
    L: "D‏/M‏/YYYY",
    LL: "D MMMM YYYY",
  },
  weekdaysShort: ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"],
};
