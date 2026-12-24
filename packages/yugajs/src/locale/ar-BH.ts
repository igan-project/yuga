import { type yuga } from "yugajs";
import duration from "./duration/ar-BH.js";
import range from "./range/ar-BH.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-BH", packs: [duration, range, recurrence] };
