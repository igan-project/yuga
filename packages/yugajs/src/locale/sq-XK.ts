import { type yuga } from "yugajs";
import words from "./words/sq.js";
import range from "./range/sq-XK.js";
import recurrence from "./recurrence/sq.js";

export default <yuga.LocalePack>{ tag: "sq-XK", packs: [words, range, recurrence] };
