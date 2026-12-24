import { type yuga } from "yugajs";
import words from "./words/es-BZ.js";
import duration from "./duration/es-419.js";
import range from "./range/es-BZ.js";
import recurrence from "./recurrence/es.js";

export default <yuga.LocalePack>{ tag: "es-BZ", packs: [words, duration, range, recurrence] };
