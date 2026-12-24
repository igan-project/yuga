import { type yuga } from "yugajs";
import duration from "./duration/sk.js";
import range from "./range/sk.js";
import recurrence from "./recurrence/sk.js";

export default <yuga.LocalePack>{ tag: "sk", packs: [duration, range, recurrence] };
