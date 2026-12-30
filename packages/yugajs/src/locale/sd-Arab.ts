import { type yuga } from "yugajs";
import words from "./words/sd.js";
import date from "./date/sd-Arab.js";
import recurrence from "./recurrence/sd.js";

export default <yuga.LocalePack>{ tag: "sd-Arab", packs: [words, date, recurrence] };
