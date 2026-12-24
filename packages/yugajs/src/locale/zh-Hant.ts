import { type yuga } from "yugajs";
import duration from "./duration/zh-Hant.js";
import range from "./range/zh-Hant.js";
import recurrence from "./recurrence/zh-Hant.js";

export default <yuga.LocalePack>{ tag: "zh-Hant", packs: [duration, range, recurrence] };
