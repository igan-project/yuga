import { type yuga } from "yugajs";
import words from "./words/rw.js";
import date from "./date/rw.js";

export default <yuga.LocalePack>{ tag: "rw", packs: [words, date] };
