import { type yuga } from "yugajs";
import words from "./words/es-NI.js";
import duration from "./duration/es-419.js";
import range from "./range/es-NI.js";
import recurrence from "./recurrence/es.js";

export default <yuga.LocalePack>{ tag: "es-NI", packs: [words, duration, range, recurrence] };
