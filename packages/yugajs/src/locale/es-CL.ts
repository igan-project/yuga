import { type yuga } from "yugajs";
import words from "./words/es-CL.js";
import duration from "./duration/es-CL.js";
import range from "./range/es-CL.js";
import recurrence from "./recurrence/es.js";

export default <yuga.LocalePack>{ tag: "es-CL", packs: [words, duration, range, recurrence] };
