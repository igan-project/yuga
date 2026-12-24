import { type yuga } from "yugajs";
import words from "./words/pt-PT.js";
import duration from "./duration/pt-AO.js";
import range from "./range/pt-AO.js";
import recurrence from "./recurrence/pt.js";

export default <yuga.LocalePack>{ tag: "pt-AO", packs: [words, duration, range, recurrence] };
