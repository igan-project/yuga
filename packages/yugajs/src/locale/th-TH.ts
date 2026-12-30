import { type yuga } from "yugajs";
import words from "./words/th.js";
import date from "./date/th-TH.js";
import recurrence from "./recurrence/th.js";

export default <yuga.LocalePack>{ tag: "th-TH", packs: [words, date, recurrence] };
