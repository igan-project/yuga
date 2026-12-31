import { type yuga } from "yugajs";
import words from "./words/lv.js";
import date from "./date/lv.js";
import recurrence from "./recurrence/lv.js";

export default <yuga.LocalePack>{ tag: "lv", packs: [words, date, recurrence] };
