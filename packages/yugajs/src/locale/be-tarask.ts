import { type yuga } from "yugajs";
import words from "./words/be.js";
import date from "./date/be.js";
import recurrence from "./recurrence/be.js";

export default <yuga.LocalePack>{ tag: "be-tarask", packs: [words, date, recurrence] };
