import { type yuga } from "yugajs";
import { periods } from "../../addons/locales/periods.js";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "kk-Arab",
  meridiem: periods("ت د|ت ك"),
  relativeWords: {
    second: {
      past: "{0} سەكۋند بۇرىن",
      future: "{0} سەكۋندتان كەيىن",
      plain: "{0} سەكۋند",
      named: { "0": "قازىر" },
    },
    minute: {
      past: "{0} مينۋت بۇرىن",
      future: "{0} مينۋتتان كەيىن",
      plain: "{0} مينۋت",
      named: { "0": "وسى مينۋت" },
    },
    hour: {
      past: "{0} ساعات بۇرىن",
      future: "{0} ساعاتتان كەيىن",
      plain: "{0} ساعات",
      named: { "0": "وسى ساعات" },
    },
    day: {
      past: "{0} كۇن بۇرىن",
      future: "{0} كۇننەن كەيىن",
      plain: "{0} كۇن",
      named: { "0": "بۇگىن", "1": "ەرتەڭ", "-1": "كەشە" },
    },
    week: {
      past: "{0} اپتا بۇرىن",
      future: "{0} اپتادان كەيىن",
      plain: "{0} اپتا",
      named: { "0": "وسى اپتا", "1": "كەلەسى اپتا", "-1": "وتكەن اپتا" },
    },
    month: {
      past: "{0} اي بۇرىن",
      future: "{0} ايدان كەيىن",
      plain: "{0} اي",
      named: { "0": "وسى اي", "1": "كەلەسى اي", "-1": "وتكەن اي" },
    },
    year: {
      past: "{0} جىل بۇرىن",
      future: "{0} جىلدان كەيىن",
      plain: "{0} جىل",
      named: { "0": "بيىلعى جىل", "1": "كەلەسى جىل", "-1": "بىلتىرعى جىل" },
    },
  },
};
