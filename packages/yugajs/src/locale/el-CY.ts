import { type yuga } from "yugajs";
import words from "./words/el-CY.js";
import date from "./date/el-CY.js";
import recurrence from "./recurrence/el.js";

export default <yuga.LocalePack>{ tag: "el-CY", packs: [words, date, recurrence] };
