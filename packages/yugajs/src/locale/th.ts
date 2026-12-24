import { type yuga } from "yugajs";
import words from "./words/th.js";
import range from "./range/th.js";
import recurrence from "./recurrence/th.js";

export default <yuga.LocalePack>{ tag: "th", packs: [words, range, recurrence] };
