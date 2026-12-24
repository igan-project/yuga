import { type yuga } from "yugajs";
import duration from "./duration/hr.js";
import range from "./range/hr.js";
import recurrence from "./recurrence/hr.js";

export default <yuga.LocalePack>{ tag: "hr", packs: [duration, range, recurrence] };
