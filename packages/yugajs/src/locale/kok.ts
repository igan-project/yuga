import { type yuga } from "yugajs";
import words from "./words/kok.js";
import date from "./date/kok-Deva.js";
import recurrence from "./recurrence/kok.js";

export default <yuga.LocalePack>{ tag: "kok", packs: [words, date, recurrence] };
