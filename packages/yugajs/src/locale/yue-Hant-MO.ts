import { type yuga } from "yugajs";
import words from "./words/yue.js";
import date from "./date/yue-Hant-MO.js";
import recurrence from "./recurrence/yue.js";

export default <yuga.LocalePack>{ tag: "yue-Hant-MO", packs: [words, date, recurrence] };
