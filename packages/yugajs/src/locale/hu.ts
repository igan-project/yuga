import { type yuga } from "yugajs";
import duration from "./duration/hu.js";
import range from "./range/hu.js";
import recurrence from "./recurrence/hu.js";

export default <yuga.LocalePack>{ tag: "hu", packs: [duration, range, recurrence] };
