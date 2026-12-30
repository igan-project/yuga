import { type yuga } from "yugajs";
import words from "./words/tk.js";
import date from "./date/tk.js";
import recurrence from "./recurrence/tk.js";

export default <yuga.LocalePack>{ tag: "tk", packs: [words, date, recurrence] };
