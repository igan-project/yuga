import { type yuga } from "yugajs";
import words from "./words/el-CY.js";
import range from "./range/el.js";
import recurrence from "./recurrence/el.js";

export default <yuga.LocalePack>{ tag: "el-CY", packs: [words, range, recurrence] };
