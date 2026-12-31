import { type yuga } from "yugajs";
import words from "./words/kk-Arab.js";
import date from "./date/kk-Arab.js";
import recurrence from "./recurrence/kk-Arab.js";

export default <yuga.LocalePack>{ tag: "kk-Arab", packs: [words, date, recurrence] };
