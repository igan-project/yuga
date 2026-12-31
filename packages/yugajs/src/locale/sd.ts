import { type yuga } from "yugajs";
import words from "./words/sd.js";
import date from "./date/sd.js";
import recurrence from "./recurrence/sd.js";

export default <yuga.LocalePack>{ tag: "sd", packs: [words, date, recurrence] };
