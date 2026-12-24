import { type yuga } from "yugajs";
import duration from "./duration/zh-HK.js";
import range from "./range/zh-MO.js";
import recurrence from "./recurrence/zh-Hant.js";

export default <yuga.LocalePack>{ tag: "zh-Hant-MO", packs: [duration, range, recurrence] };
