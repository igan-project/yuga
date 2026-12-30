import { type yuga } from "yugajs";
import date from "./date/kk.js";
import recurrence from "./recurrence/kk.js";

export default <yuga.LocalePack>{ tag: "kk", packs: [date, recurrence] };
