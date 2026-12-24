import { type yuga } from "yugajs";
import duration from "./duration/it.js";
import range from "./range/it.js";
import recurrence from "./recurrence/it.js";

export default <yuga.LocalePack>{ tag: "it", packs: [duration, range, recurrence] };
