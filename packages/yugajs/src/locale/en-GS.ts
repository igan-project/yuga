import { type yuga } from "yugajs";
import words from "./words/en-GS.js";
import duration from "./duration/en-001.js";
import date from "./date/en-GS.js";

export default <yuga.LocalePack>{ tag: "en-GS", packs: [words, duration, date] };
