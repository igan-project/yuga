import { type yuga } from "yugajs";
import words from "./words/ru.js";
import duration from "./duration/ru.js";
import range from "./range/ru-UA.js";
import recurrence from "./recurrence/ru.js";

export default <yuga.LocalePack>{ tag: "ru-UA", packs: [words, duration, range, recurrence] };
