import { type yuga } from "yugajs";
import words from "./words/eo.js";
import date from "./date/eo.js";

export default <yuga.LocalePack>{ tag: "eo", packs: [words, date] };
