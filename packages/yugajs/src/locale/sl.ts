import { type yuga } from "yugajs";
import range from "./range/sl.js";
import recurrence from "./recurrence/sl.js";

export default <yuga.LocalePack>{ tag: "sl", packs: [range, recurrence] };
