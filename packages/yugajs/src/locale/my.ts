import { type yuga } from "yugajs";
import range from "./range/my.js";
import recurrence from "./recurrence/my.js";

export default <yuga.LocalePack>{ tag: "my", packs: [range, recurrence] };
