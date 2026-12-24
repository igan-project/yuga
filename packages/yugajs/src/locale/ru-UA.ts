import { type yuga } from "yugajs";
import duration from "./duration/ru.js";
import range from "./range/ru-UA.js";
import recurrence from "./recurrence/ru.js";

export default <yuga.LocalePack>{ tag: "ru-UA", packs: [duration, range, recurrence] };
