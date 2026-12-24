import { type yuga } from "yugajs";
import duration from "./duration/ar-PS.js";
import range from "./range/ar-PS.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-PS", packs: [duration, range, recurrence] };
