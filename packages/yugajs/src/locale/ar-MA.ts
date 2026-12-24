import { type yuga } from "yugajs";
import duration from "./duration/ar-MA.js";
import range from "./range/ar-MA.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-MA", packs: [duration, range, recurrence] };
