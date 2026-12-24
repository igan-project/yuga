import { type yuga } from "yugajs";
import words from "./words/es-EC.js";
import duration from "./duration/es-419.js";
import range from "./range/es-EC.js";
import recurrence from "./recurrence/es.js";

export default <yuga.LocalePack>{ tag: "es-EC", packs: [words, duration, range, recurrence] };
