import { type yuga } from "yugajs";
import words from "./words/so-KE.js";
import date from "./date/so-KE.js";
import recurrence from "./recurrence/so.js";

export default <yuga.LocalePack>{ tag: "so-KE", packs: [words, date, recurrence] };
