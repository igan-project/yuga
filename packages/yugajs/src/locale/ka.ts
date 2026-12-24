import { type yuga } from "yugajs";
import range from "./range/ka.js";
import recurrence from "./recurrence/ka.js";

export default <yuga.LocalePack>{ tag: "ka", packs: [range, recurrence] };
