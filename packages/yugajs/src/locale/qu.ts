import { type yuga } from "yugajs";
import words from "./words/qu.js";
import date from "./date/qu.js";
import recurrence from "./recurrence/qu.js";

export default <yuga.LocalePack>{ tag: "qu", packs: [words, date, recurrence] };
