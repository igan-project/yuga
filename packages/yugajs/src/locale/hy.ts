import { type yuga } from "yugajs";
import duration from "./duration/hy.js";
import range from "./range/hy.js";
import recurrence from "./recurrence/hy.js";

export default <yuga.LocalePack>{ tag: "hy", packs: [duration, range, recurrence] };
