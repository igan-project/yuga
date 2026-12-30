import { type yuga } from "yugajs";
import duration from "./duration/en.js";
import date from "./date/en-UM.js";

export default <yuga.LocalePack>{ tag: "en-UM", packs: [duration, date] };
