import { type yuga } from "yugajs";
import words from "./words/chr.js";
import date from "./date/chr.js";
import recurrence from "./recurrence/chr.js";

export default <yuga.LocalePack>{ tag: "chr", packs: [words, date, recurrence] };
