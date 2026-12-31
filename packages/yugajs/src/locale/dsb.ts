import { type yuga } from "yugajs";
import words from "./words/dsb.js";
import date from "./date/dsb.js";
import recurrence from "./recurrence/dsb.js";

export default <yuga.LocalePack>{ tag: "dsb", packs: [words, date, recurrence] };
