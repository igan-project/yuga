import { type yuga } from "yugajs";
import range from "./range/zu.js";
import recurrence from "./recurrence/zu.js";

export default <yuga.LocalePack>{ tag: "zu", packs: [range, recurrence] };
