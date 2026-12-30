import { type yuga } from "yugajs";
import words from "./words/az.js";
import date from "./date/az-Latn.js";
import recurrence from "./recurrence/az.js";

export default <yuga.LocalePack>{ tag: "az-Latn", packs: [words, date, recurrence] };
