import { type yuga } from "yugajs";
import range from "./range/is.js";
import recurrence from "./recurrence/is.js";

export default <yuga.LocalePack>{ tag: "is", packs: [range, recurrence] };
