import { type yuga } from "yugajs";
import duration from "./duration/ar-SS.js";
import range from "./range/ar-SS.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-SS", packs: [duration, range, recurrence] };
