import { type yuga } from "yugajs";
import words from "./words/ru-KZ.js";
import duration from "./duration/ru.js";
import range from "./range/ru.js";
import recurrence from "./recurrence/ru.js";

export default <yuga.LocalePack>{ tag: "ru-KZ", packs: [words, duration, range, recurrence] };
