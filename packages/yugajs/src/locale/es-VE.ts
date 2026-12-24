import { type yuga } from "yugajs";
import words from "./words/es-VE.js";
import duration from "./duration/es-VE.js";
import range from "./range/es-VE.js";
import recurrence from "./recurrence/es.js";

export default <yuga.LocalePack>{ tag: "es-VE", packs: [words, duration, range, recurrence] };
