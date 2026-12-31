import { type yuga } from "yugajs";
import duration from "./duration/af.js";
import date from "./date/af-NA.js";
import recurrence from "./recurrence/af.js";

export default <yuga.LocalePack>{ tag: "af-NA", packs: [duration, date, recurrence] };
