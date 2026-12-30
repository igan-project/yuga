import { type yuga } from "yugajs";
import date from "./date/eu.js";
import recurrence from "./recurrence/eu.js";

export default <yuga.LocalePack>{ tag: "eu", packs: [date, recurrence] };
