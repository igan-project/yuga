import { type yuga } from "yugajs";
import range from "./range/so.js";
import recurrence from "./recurrence/so.js";

export default <yuga.LocalePack>{ tag: "so", packs: [range, recurrence] };
