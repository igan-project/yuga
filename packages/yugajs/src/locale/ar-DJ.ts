import { type yuga } from "yugajs";
import duration from "./duration/ar-DJ.js";
import range from "./range/ar-DJ.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-DJ", packs: [duration, range, recurrence] };
