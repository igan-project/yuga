import { type yuga } from "yugajs";
import words from "./words/dsb.js";
import range from "./range/dsb.js";
import recurrence from "./recurrence/dsb.js";

export default <yuga.LocalePack>{ tag: "dsb", packs: [words, range, recurrence] };
