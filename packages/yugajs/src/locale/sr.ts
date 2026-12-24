import { type yuga } from "yugajs";
import range from "./range/sr.js";
import recurrence from "./recurrence/sr.js";

export default <yuga.LocalePack>{ tag: "sr", packs: [range, recurrence] };
