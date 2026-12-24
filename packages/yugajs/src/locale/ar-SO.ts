import { type yuga } from "yugajs";
import duration from "./duration/ar-SO.js";
import range from "./range/ar-SO.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-SO", packs: [duration, range, recurrence] };
