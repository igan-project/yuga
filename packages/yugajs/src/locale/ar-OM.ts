import { type yuga } from "yugajs";
import duration from "./duration/ar-OM.js";
import range from "./range/ar-OM.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-OM", packs: [duration, range, recurrence] };
