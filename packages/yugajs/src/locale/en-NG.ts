import { type yuga } from "yugajs";
import words from "./words/en-001.js";
import duration from "./duration/en-001.js";
import date from "./date/en-NG.js";

export default <yuga.LocalePack>{ tag: "en-NG", packs: [words, duration, date] };
