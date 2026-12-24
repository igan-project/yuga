import { type yuga } from "yugajs";
import range from "./range/mn.js";
import recurrence from "./recurrence/mn.js";

export default <yuga.LocalePack>{ tag: "mn", packs: [range, recurrence] };
