import { type yuga } from "yugajs";
import duration from "./duration/ar-SA.js";
import range from "./range/ar-SA.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-SA", packs: [duration, range, recurrence] };
