import { type yuga } from "yugajs";
import duration from "./duration/cs.js";
import range from "./range/cs.js";
import recurrence from "./recurrence/cs.js";

export default <yuga.LocalePack>{ tag: "cs", packs: [duration, range, recurrence] };
