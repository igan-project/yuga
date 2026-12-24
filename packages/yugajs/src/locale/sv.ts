import { type yuga } from "yugajs";
import duration from "./duration/sv.js";
import range from "./range/sv.js";
import recurrence from "./recurrence/sv.js";

export default <yuga.LocalePack>{ tag: "sv", packs: [duration, range, recurrence] };
