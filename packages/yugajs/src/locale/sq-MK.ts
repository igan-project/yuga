import { type yuga } from "yugajs";
import words from "./words/sq.js";
import range from "./range/sq-MK.js";
import recurrence from "./recurrence/sq.js";

export default <yuga.LocalePack>{ tag: "sq-MK", packs: [words, range, recurrence] };
