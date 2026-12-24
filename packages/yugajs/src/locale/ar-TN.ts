import { type yuga } from "yugajs";
import duration from "./duration/ar.js";
import range from "./range/ar-TN.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-TN", packs: [duration, range, recurrence] };
