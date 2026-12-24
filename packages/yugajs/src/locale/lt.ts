import { type yuga } from "yugajs";
import range from "./range/lt.js";
import recurrence from "./recurrence/lt.js";

export default <yuga.LocalePack>{ tag: "lt", packs: [range, recurrence] };
