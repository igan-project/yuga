import { type yuga } from "yugajs";
import parent from "./en-001.js";

export default <yuga.WordsPack>{
  ...parent,
  kind: "words",
  tag: "en-GB",
  serves: undefined,
  formats: {
    LT: "HH:mm",
    LTS: "HH:mm:ss",
    L: "DD/MM/YYYY",
    LL: "D MMMM YYYY",
    LLL: "D MMMM YYYY[ at ]HH:mm",
    LLLL: "dddd, D MMMM YYYY[ at ]HH:mm",
  },
  monthsShort: [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sept",
    "Oct",
    "Nov",
    "Dec",
  ],
  $monthsShort: undefined,
};
