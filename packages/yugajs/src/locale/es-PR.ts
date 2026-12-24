import { type yuga } from "yugajs";
import words from "./words/es-PR.js";
import duration from "./duration/es-419.js";
import range from "./range/es-PR.js";
import recurrence from "./recurrence/es.js";

export default <yuga.LocalePack>{ tag: "es-PR", packs: [words, duration, range, recurrence] };
