import { type yuga } from "yugajs";
import duration from "./duration/ar-ER.js";
import range from "./range/ar-ER.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-ER", packs: [duration, range, recurrence] };
