import { type yuga } from "yugajs";
import duration from "./duration/pt-BR.js";
import date from "./date/pt-BR.js";
import recurrence from "./recurrence/pt.js";

export default <yuga.LocalePack>{ tag: "pt-BR", packs: [duration, date, recurrence] };
