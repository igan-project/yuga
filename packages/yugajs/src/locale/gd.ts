import { type yuga } from "yugajs";
import range from "./range/gd.js";
import recurrence from "./recurrence/gd.js";

export default <yuga.LocalePack>{ tag: "gd", packs: [range, recurrence] };
