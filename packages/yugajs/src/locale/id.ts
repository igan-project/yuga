import { type yuga } from "yugajs";
import duration from "./duration/id.js";
import range from "./range/id.js";
import recurrence from "./recurrence/id.js";

export default <yuga.LocalePack>{ tag: "id", packs: [duration, range, recurrence] };
