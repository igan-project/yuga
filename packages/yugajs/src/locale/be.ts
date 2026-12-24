import { type yuga } from "yugajs";
import range from "./range/be.js";
import recurrence from "./recurrence/be.js";

export default <yuga.LocalePack>{ tag: "be", packs: [range, recurrence] };
