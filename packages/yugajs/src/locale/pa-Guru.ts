import { type yuga } from "yugajs";
import words from "./words/pa.js";
import date from "./date/pa-Guru.js";
import recurrence from "./recurrence/pa.js";

export default <yuga.LocalePack>{ tag: "pa-Guru", packs: [words, date, recurrence] };
