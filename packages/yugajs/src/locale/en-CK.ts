import { type yuga } from "yugajs";
import words from "./words/en-001.js";
import duration from "./duration/en-001.js";
import date from "./date/en-CK.js";

export default <yuga.LocalePack>{ tag: "en-CK", packs: [words, duration, date] };
