import { type yuga } from "yugajs";
import range from "./range/km.js";
import recurrence from "./recurrence/km.js";

export default <yuga.LocalePack>{ tag: "km", packs: [range, recurrence] };
