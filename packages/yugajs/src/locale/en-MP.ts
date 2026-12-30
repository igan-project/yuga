import { type yuga } from "yugajs";
import duration from "./duration/en.js";
import date from "./date/en-MP.js";

export default <yuga.LocalePack>{ tag: "en-MP", packs: [duration, date] };
