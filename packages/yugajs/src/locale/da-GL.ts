import { type yuga } from "yugajs";
import duration from "./duration/da-GL.js";
import date from "./date/da-GL.js";
import recurrence from "./recurrence/da.js";

export default <yuga.LocalePack>{ tag: "da-GL", packs: [duration, date, recurrence] };
