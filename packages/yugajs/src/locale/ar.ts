import { type yuga } from "yugajs";
import duration from "./duration/ar.js";
import range from "./range/ar.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar", packs: [duration, range, recurrence] };
