import { type yuga } from "yugajs";
import parent from "./en-001.js";

export default <yuga.WordsPack>{
  ...parent,
  kind: "words",
  tag: "en-150",
  serves:
    "en-AT en-BE en-CH en-CZ en-DE en-DK en-EE en-ES en-FI en-FR en-GE en-HU en-IT en-LT en-LV en-NL en-NO en-PL en-PT en-RO en-SE en-SI en-SK en-UA",
  formats: {
    LT: "HH:mm",
    LTS: "HH:mm:ss",
    L: "DD/MM/YYYY",
    LL: "D MMMM YYYY",
    LLL: "D MMMM YYYY [at] HH:mm",
    LLLL: "dddd, D MMMM YYYY [at] HH:mm",
    l: "D/M/YYYY",
    ll: "D MMM YYYY",
    lll: "D MMM YYYY [at] HH:mm",
    llll: "ddd, D MMM YYYY [at] HH:mm",
  },
};
