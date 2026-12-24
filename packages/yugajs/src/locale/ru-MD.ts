import { type yuga } from "yugajs";
import words from "./words/ru-MD.js";
import duration from "./duration/ru.js";
import range from "./range/ru.js";
import recurrence from "./recurrence/ru.js";

export default <yuga.LocalePack>{ tag: "ru-MD", packs: [words, duration, range, recurrence] };
