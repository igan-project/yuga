import { type yuga } from "yugajs";
import range from "./range/si.js";
import recurrence from "./recurrence/si.js";

export default <yuga.LocalePack>{ tag: "si", packs: [range, recurrence] };
