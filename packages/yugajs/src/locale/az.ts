import { type yuga } from "yugajs";
import range from "./range/az.js";
import recurrence from "./recurrence/az.js";

export default <yuga.LocalePack>{ tag: "az", packs: [range, recurrence] };
