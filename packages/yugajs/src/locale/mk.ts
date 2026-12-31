import { type yuga } from "yugajs";
import words from "./words/mk.js";
import date from "./date/mk.js";
import recurrence from "./recurrence/mk.js";

export default <yuga.LocalePack>{ tag: "mk", packs: [words, date, recurrence] };
