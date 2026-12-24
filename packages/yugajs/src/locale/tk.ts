import { type yuga } from "yugajs";
import words from "./words/tk.js";
import range from "./range/tk.js";
import recurrence from "./recurrence/tk.js";

export default <yuga.LocalePack>{ tag: "tk", packs: [words, range, recurrence] };
