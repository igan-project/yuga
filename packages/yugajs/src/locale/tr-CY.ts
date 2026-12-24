import { type yuga } from "yugajs";
import duration from "./duration/tr.js";
import range from "./range/tr-CY.js";
import recurrence from "./recurrence/tr.js";

export default <yuga.LocalePack>{ tag: "tr-CY", packs: [duration, range, recurrence] };
