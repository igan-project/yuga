import { type yuga } from "yugajs";
import range from "./range/or.js";
import recurrence from "./recurrence/or.js";

export default <yuga.LocalePack>{ tag: "or", packs: [range, recurrence] };
