import { type yuga } from "yugajs";
import range from "./range/as.js";
import recurrence from "./recurrence/as.js";

export default <yuga.LocalePack>{ tag: "as", packs: [range, recurrence] };
