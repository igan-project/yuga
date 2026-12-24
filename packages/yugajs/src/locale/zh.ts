import { type yuga } from "yugajs";
import range from "./range/zh.js";
import recurrence from "./recurrence/zh.js";

export default <yuga.LocalePack>{ tag: "zh", packs: [range, recurrence] };
