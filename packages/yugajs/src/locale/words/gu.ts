import { type yuga } from "yugajs";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "gu",
  formats: {
    LT: "hh:mm A",
    LTS: "hh:mm:ss A",
    L: "D/M/YYYY",
    LL: "D MMMM, YYYY",
    LLL: "D MMMM, YYYY hh:mm A",
    LLLL: "dddd, D MMMM, YYYY hh:mm A",
  },
  monthsShort: [
    "જાન્યુ",
    "ફેબ્રુ",
    "માર્ચ",
    "એપ્રિલ",
    "મે",
    "જૂન",
    "જુલાઈ",
    "ઑગસ્ટ",
    "સપ્ટે",
    "ઑક્ટો",
    "નવે",
    "ડિસે",
  ],
  $monthsShort: undefined,
};
