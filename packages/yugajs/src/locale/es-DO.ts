import { type yuga } from "yugajs";
import words from "./words/es-DO.js";
import duration from "./duration/es-419.js";
import range from "./range/es-DO.js";
import recurrence from "./recurrence/es.js";

export default <yuga.LocalePack>{ tag: "es-DO", packs: [words, duration, range, recurrence] };
