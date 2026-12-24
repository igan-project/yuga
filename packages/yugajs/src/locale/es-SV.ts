import { type yuga } from "yugajs";
import words from "./words/es-SV.js";
import duration from "./duration/es-419.js";
import range from "./range/es-SV.js";
import recurrence from "./recurrence/es.js";

export default <yuga.LocalePack>{ tag: "es-SV", packs: [words, duration, range, recurrence] };
