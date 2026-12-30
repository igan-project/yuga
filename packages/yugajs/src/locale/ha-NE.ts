import { type yuga } from "yugajs";
import words from "./words/ha.js";
import date from "./date/ha-NE.js";
import recurrence from "./recurrence/ha.js";

export default <yuga.LocalePack>{ tag: "ha-NE", packs: [words, date, recurrence] };
