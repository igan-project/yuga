import { type yuga } from "yugajs";
import words from "./words/nb-SJ.js";
import duration from "./duration/nb.js";
import range from "./range/nb.js";
import recurrence from "./recurrence/no.js";

export default <yuga.LocalePack>{ tag: "nb-SJ", packs: [words, duration, range, recurrence] };
