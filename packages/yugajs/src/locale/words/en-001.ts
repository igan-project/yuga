import { type yuga } from "yugajs";
import serves from "../serves/en-001.js";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "en-001",
  serves,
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
