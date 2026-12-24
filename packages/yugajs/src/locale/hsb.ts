import { type yuga } from "yugajs";
import words from "./words/hsb.js";
import range from "./range/hsb.js";
import recurrence from "./recurrence/hsb.js";

export default <yuga.LocalePack>{ tag: "hsb", packs: [words, range, recurrence] };
