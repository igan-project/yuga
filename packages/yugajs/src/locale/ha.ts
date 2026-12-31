import { type yuga } from "yugajs";
import words from "./words/ha.js";
import date from "./date/ha.js";
import recurrence from "./recurrence/ha.js";

export default <yuga.LocalePack>{ tag: "ha", packs: [words, date, recurrence] };
