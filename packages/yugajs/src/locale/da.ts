import { type yuga } from "yugajs";
import duration from "./duration/da.js";
import range from "./range/da.js";
import recurrence from "./recurrence/da.js";

export default <yuga.LocalePack>{ tag: "da", packs: [duration, range, recurrence] };
