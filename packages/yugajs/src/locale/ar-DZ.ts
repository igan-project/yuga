import { type yuga } from "yugajs";
import duration from "./duration/ar.js";
import range from "./range/ar-DZ.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-DZ", packs: [duration, range, recurrence] };
