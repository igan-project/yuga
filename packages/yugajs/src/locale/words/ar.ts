import { type yuga } from "yugajs";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "ar",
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
