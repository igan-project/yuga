import { type yuga } from "yugajs";
import words from "./words/bg.js";
import date from "./date/bg.js";
import recurrence from "./recurrence/bg.js";

export default <yuga.LocalePack>{ tag: "bg", packs: [words, date, recurrence] };
