import { type yuga } from "yugajs";
import words from "./words/chr.js";
import range from "./range/chr.js";
import recurrence from "./recurrence/chr.js";

export default <yuga.LocalePack>{ tag: "chr", packs: [words, range, recurrence] };
