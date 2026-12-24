import { type yuga } from "yugajs";
import range from "./range/te.js";
import recurrence from "./recurrence/te.js";

export default <yuga.LocalePack>{ tag: "te", packs: [range, recurrence] };
