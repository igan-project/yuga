import { type yuga } from "yugajs";
import range from "./range/jv.js";
import recurrence from "./recurrence/jv.js";

export default <yuga.LocalePack>{ tag: "jv", packs: [range, recurrence] };
