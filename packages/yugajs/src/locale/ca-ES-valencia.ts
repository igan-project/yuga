import { type yuga } from "yugajs";
import words from "./words/ca.js";
import duration from "./duration/ca.js";
import date from "./date/ca-ES.js";
import recurrence from "./recurrence/ca.js";

export default <yuga.LocalePack>{
  tag: "ca-ES-valencia",
  packs: [words, duration, date, recurrence],
};
