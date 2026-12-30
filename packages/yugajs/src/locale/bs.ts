import { type yuga } from "yugajs";
import words from "./words/bs.js";
import date from "./date/bs.js";
import recurrence from "./recurrence/bs.js";

export default <yuga.LocalePack>{ tag: "bs", packs: [words, date, recurrence] };
