import { type yuga } from "yugajs";
import duration from "./duration/en.js";
import date from "./date/en-AS.js";

export default <yuga.LocalePack>{ tag: "en-AS", packs: [duration, date] };
