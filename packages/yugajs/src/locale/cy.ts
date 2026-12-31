import { type yuga } from "yugajs";
import words from "./words/cy.js";
import date from "./date/cy.js";
import recurrence from "./recurrence/cy.js";

export default <yuga.LocalePack>{ tag: "cy", packs: [words, date, recurrence] };
