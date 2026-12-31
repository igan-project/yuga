import { type yuga } from "yugajs";
import duration from "./duration/af.js";
import date from "./date/af.js";
import recurrence from "./recurrence/af.js";

export default <yuga.LocalePack>{ tag: "af", packs: [duration, date, recurrence] };
