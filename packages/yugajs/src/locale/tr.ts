import { type yuga } from "yugajs";
import duration from "./duration/tr.js";
import range from "./range/tr.js";
import recurrence from "./recurrence/tr.js";

export default <yuga.LocalePack>{ tag: "tr", packs: [duration, range, recurrence] };
