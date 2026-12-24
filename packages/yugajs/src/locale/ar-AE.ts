import { type yuga } from "yugajs";
import duration from "./duration/ar-AE.js";
import range from "./range/ar-AE.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-AE", packs: [duration, range, recurrence] };
