import { type yuga } from "yugajs";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "mr",
  formats: {
    LT: "h:mm A",
    LTS: "h:mm:ss A",
    L: "D/M/YYYY",
    LL: "D MMMM, YYYY",
    LLL: "D MMMM, YYYY रोजी h:mm A वाजता",
    LLLL: "dddd, D MMMM, YYYY रोजी h:mm A",
  },
  weekdaysMin: ["र", "सो", "मं", "बु", "गु", "शु", "श"],
};
