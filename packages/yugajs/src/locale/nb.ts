import { type yuga } from "yugajs";
import words from "./words/nb.js";
import duration from "./duration/nb.js";
import range from "./range/nb.js";
import recurrence from "./recurrence/no.js";

export default <yuga.LocalePack>{ tag: "nb", packs: [words, duration, range, recurrence] };
