import { type yuga } from "yugajs";
import words from "./words/yue.js";
import date from "./date/yue-Hant.js";
import recurrence from "./recurrence/yue.js";

export default <yuga.LocalePack>{ tag: "yue-Hant", packs: [words, date, recurrence] };
