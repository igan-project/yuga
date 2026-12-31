import { type yuga } from "yugajs";
import duration from "./duration/id.js";
import date from "./date/id.js";
import recurrence from "./recurrence/id.js";

export default <yuga.LocalePack>{ tag: "id", packs: [duration, date, recurrence] };
