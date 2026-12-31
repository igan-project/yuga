import { type yuga } from "yugajs";
import words from "./words/hsb.js";
import date from "./date/hsb.js";
import recurrence from "./recurrence/hsb.js";

export default <yuga.LocalePack>{ tag: "hsb", packs: [words, date, recurrence] };
