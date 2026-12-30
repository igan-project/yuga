import { type yuga } from "yugajs";
import duration from "./duration/ne.js";
import date from "./date/ne.js";
import recurrence from "./recurrence/ne.js";

export default <yuga.LocalePack>{ tag: "ne", packs: [duration, date, recurrence] };
