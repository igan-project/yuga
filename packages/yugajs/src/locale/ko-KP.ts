import { type yuga } from "yugajs";
import date from "./date/ko-KP.js";
import recurrence from "./recurrence/ko.js";

export default <yuga.LocalePack>{ tag: "ko-KP", packs: [date, recurrence] };
