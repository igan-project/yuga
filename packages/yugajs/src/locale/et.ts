import { type yuga } from "yugajs";
import words from "./words/et.js";
import date from "./date/et.js";
import recurrence from "./recurrence/et.js";

export default <yuga.LocalePack>{ tag: "et", packs: [words, date, recurrence] };
