import { type yuga } from "yugajs";
import date from "./date/so-ET.js";
import recurrence from "./recurrence/so.js";

export default <yuga.LocalePack>{ tag: "so-ET", packs: [date, recurrence] };
