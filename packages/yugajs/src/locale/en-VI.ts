import { type yuga } from "yugajs";
import duration from "./duration/en.js";
import date from "./date/en-VI.js";

export default <yuga.LocalePack>{ tag: "en-VI", packs: [duration, date] };
