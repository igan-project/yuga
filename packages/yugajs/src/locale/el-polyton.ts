import { type yuga } from "yugajs";
import words from "./words/el.js";
import date from "./date/el.js";
import recurrence from "./recurrence/el.js";

export default <yuga.LocalePack>{ tag: "el-polyton", packs: [words, date, recurrence] };
