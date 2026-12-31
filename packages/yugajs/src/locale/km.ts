import { type yuga } from "yugajs";
import date from "./date/km.js";
import recurrence from "./recurrence/km.js";

export default <yuga.LocalePack>{ tag: "km", packs: [date, recurrence] };
