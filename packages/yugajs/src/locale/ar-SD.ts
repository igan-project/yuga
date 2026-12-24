import { type yuga } from "yugajs";
import duration from "./duration/ar-SD.js";
import range from "./range/ar-SD.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-SD", packs: [duration, range, recurrence] };
