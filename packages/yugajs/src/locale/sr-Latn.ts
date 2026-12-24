import { type yuga } from "yugajs";
import range from "./range/sr-Latn.js";
import recurrence from "./recurrence/sr-Latn.js";

export default <yuga.LocalePack>{ tag: "sr-Latn", packs: [range, recurrence] };
