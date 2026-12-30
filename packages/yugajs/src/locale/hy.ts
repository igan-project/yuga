import { type yuga } from "yugajs";
import duration from "./duration/hy.js";
import date from "./date/hy.js";
import recurrence from "./recurrence/hy.js";

export default <yuga.LocalePack>{ tag: "hy", packs: [duration, date, recurrence] };
