import { type yuga } from "yugajs";
import words from "./words/es-HN.js";
import duration from "./duration/es-419.js";
import range from "./range/es-HN.js";
import recurrence from "./recurrence/es.js";

export default <yuga.LocalePack>{ tag: "es-HN", packs: [words, duration, range, recurrence] };
