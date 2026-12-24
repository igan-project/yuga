import { type yuga } from "yugajs";
import range from "./range/sw.js";
import recurrence from "./recurrence/sw.js";

export default <yuga.LocalePack>{ tag: "sw", packs: [range, recurrence] };
