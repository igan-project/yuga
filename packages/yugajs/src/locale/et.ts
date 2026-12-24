import { type yuga } from "yugajs";
import words from "./words/et.js";
import range from "./range/et.js";
import recurrence from "./recurrence/et.js";

export default <yuga.LocalePack>{ tag: "et", packs: [words, range, recurrence] };
