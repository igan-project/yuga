import { type yuga } from "yugajs";
import words from "./words/ru-KG.js";
import duration from "./duration/ru.js";
import date from "./date/ru-KG.js";
import recurrence from "./recurrence/ru.js";

export default <yuga.LocalePack>{ tag: "ru-KG", packs: [words, duration, date, recurrence] };
