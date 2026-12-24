import { type yuga } from "yugajs";
import duration from "./duration/zh-Hant.js";
import range from "./range/zh-Hant-MY.js";
import recurrence from "./recurrence/zh-Hant.js";

export default <yuga.LocalePack>{ tag: "zh-Hant-MY", packs: [duration, range, recurrence] };
