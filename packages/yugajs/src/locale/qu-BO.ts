import { type yuga } from "yugajs";
import words from "./words/qu.js";
import date from "./date/qu-BO.js";
import recurrence from "./recurrence/qu.js";

export default <yuga.LocalePack>{ tag: "qu-BO", packs: [words, date, recurrence] };
