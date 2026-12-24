import { type yuga } from "yugajs";
import range from "./range/kk.js";
import recurrence from "./recurrence/kk.js";

export default <yuga.LocalePack>{ tag: "kk", packs: [range, recurrence] };
