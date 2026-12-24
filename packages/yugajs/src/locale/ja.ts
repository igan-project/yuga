import { type yuga } from "yugajs";
import duration from "./duration/ja.js";
import range from "./range/ja.js";
import recurrence from "./recurrence/ja.js";

export default <yuga.LocalePack>{ tag: "ja", packs: [duration, range, recurrence] };
