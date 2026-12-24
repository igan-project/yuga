import { type yuga } from "yugajs";
import words from "./words/es-CO.js";
import duration from "./duration/es-CO.js";
import range from "./range/es-CO.js";
import recurrence from "./recurrence/es.js";

export default <yuga.LocalePack>{ tag: "es-CO", packs: [words, duration, range, recurrence] };
