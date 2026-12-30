import { type yuga } from "yugajs";
import date from "./date/so.js";
import recurrence from "./recurrence/so.js";

export default <yuga.LocalePack>{ tag: "so", packs: [date, recurrence] };
