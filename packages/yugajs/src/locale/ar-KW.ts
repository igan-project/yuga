import { type yuga } from "yugajs";
import duration from "./duration/ar-KW.js";
import range from "./range/ar-KW.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-KW", packs: [duration, range, recurrence] };
