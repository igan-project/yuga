import { type yuga } from "yugajs";
import range from "./range/fil.js";
import recurrence from "./recurrence/fil.js";

export default <yuga.LocalePack>{ tag: "fil", packs: [range, recurrence] };
