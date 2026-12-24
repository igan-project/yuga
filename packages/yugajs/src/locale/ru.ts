import { type yuga } from "yugajs";
import duration from "./duration/ru.js";
import range from "./range/ru.js";
import recurrence from "./recurrence/ru.js";

export default <yuga.LocalePack>{ tag: "ru", packs: [duration, range, recurrence] };
