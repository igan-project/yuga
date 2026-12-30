import { type yuga } from "yugajs";
import words from "./words/qu.js";
import date from "./date/qu-EC.js";
import recurrence from "./recurrence/qu.js";

export default <yuga.LocalePack>{ tag: "qu-EC", packs: [words, date, recurrence] };
