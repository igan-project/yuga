import { type yuga } from "yugajs";
import date from "./date/uz.js";
import recurrence from "./recurrence/uz.js";

export default <yuga.LocalePack>{ tag: "uz", packs: [date, recurrence] };
