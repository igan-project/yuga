import { type yuga } from "yugajs";
import words from "./words/my.js";
import date from "./date/my.js";
import recurrence from "./recurrence/my.js";

export default <yuga.LocalePack>{ tag: "my", packs: [words, date, recurrence] };
