import { type yuga } from "yugajs";
import words from "./words/pa.js";
import range from "./range/pa.js";
import recurrence from "./recurrence/pa.js";

export default <yuga.LocalePack>{ tag: "pa", packs: [words, range, recurrence] };
