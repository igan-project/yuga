import { type yuga } from "yugajs";
import duration from "./duration/ro.js";
import range from "./range/ro.js";
import recurrence from "./recurrence/ro.js";

export default <yuga.LocalePack>{ tag: "ro", packs: [duration, range, recurrence] };
