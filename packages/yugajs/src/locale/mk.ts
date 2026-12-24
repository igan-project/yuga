import { type yuga } from "yugajs";
import words from "./words/mk.js";
import range from "./range/mk.js";
import recurrence from "./recurrence/mk.js";

export default <yuga.LocalePack>{ tag: "mk", packs: [words, range, recurrence] };
