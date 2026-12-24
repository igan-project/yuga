import { type yuga } from "yugajs";
import words from "./words/es-BR.js";
import duration from "./duration/es-419.js";
import range from "./range/es-BR.js";
import recurrence from "./recurrence/es.js";

export default <yuga.LocalePack>{ tag: "es-BR", packs: [words, duration, range, recurrence] };
