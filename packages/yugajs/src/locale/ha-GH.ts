import { type yuga } from "yugajs";
import words from "./words/ha.js";
import date from "./date/ha-GH.js";
import recurrence from "./recurrence/ha.js";

export default <yuga.LocalePack>{ tag: "ha-GH", packs: [words, date, recurrence] };
