import { type yuga } from "yugajs";
import duration from "./duration/ne.js";
import range from "./range/ne-IN.js";
import recurrence from "./recurrence/ne.js";

export default <yuga.LocalePack>{ tag: "ne-IN", packs: [duration, range, recurrence] };
