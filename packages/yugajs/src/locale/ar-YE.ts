import { type yuga } from "yugajs";
import duration from "./duration/ar-YE.js";
import range from "./range/ar-YE.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-YE", packs: [duration, range, recurrence] };
