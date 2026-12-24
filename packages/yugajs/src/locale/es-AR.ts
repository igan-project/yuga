import { type yuga } from "yugajs";
import words from "./words/es-AR.js";
import duration from "./duration/es-AR.js";
import range from "./range/es-AR.js";
import recurrence from "./recurrence/es.js";

export default <yuga.LocalePack>{ tag: "es-AR", packs: [words, duration, range, recurrence] };
