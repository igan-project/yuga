import { type yuga } from "yugajs";
import words from "./words/ru-KZ.js";
import duration from "./duration/ru.js";
import date from "./date/ru-KZ.js";
import recurrence from "./recurrence/ru.js";

export default <yuga.LocalePack>{ tag: "ru-KZ", packs: [words, duration, date, recurrence] };
