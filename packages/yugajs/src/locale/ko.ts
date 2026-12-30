import { type yuga } from "yugajs";
import date from "./date/ko.js";
import recurrence from "./recurrence/ko.js";

export default <yuga.LocalePack>{ tag: "ko", packs: [date, recurrence] };
