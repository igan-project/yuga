import { type yuga } from "yugajs";
import duration from "./duration/it-CH.js";
import range from "./range/it.js";
import recurrence from "./recurrence/it.js";

export default <yuga.LocalePack>{ tag: "it-CH", packs: [duration, range, recurrence] };
