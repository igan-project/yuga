import { type yuga } from "yugajs";
import words from "./words/sr.js";
import date from "./date/sr-Cyrl-XK.js";
import recurrence from "./recurrence/sr.js";

export default <yuga.LocalePack>{ tag: "sr-Cyrl-XK", packs: [words, date, recurrence] };
